import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import {
  StructuredAgentOutputNullableZodSchema,
  StructuredAgentOutputZodSchema,
  parseAgentResponse,
  type AgentRequestPayload,
  type AgentResponse,
} from '@clickme/shared';
import type { PlanExecutionOptions } from './llm-provider.js';
import { PromptBuilder } from './prompt-builder.js';

const AgentGraphState = Annotation.Root({
  request: Annotation<AgentRequestPayload>,
  systemPrompt: Annotation<string>,
  userPrompt: Annotation<string>,
  feedback: Annotation<string | null>,
  plan: Annotation<AgentResponse | null>,
  validationError: Annotation<string | null>,
  attempts: Annotation<number>,
});

type GraphState = typeof AgentGraphState.State;

function findInvalidElementReference(
  plan: AgentResponse,
  request: AgentRequestPayload,
): string | null {
  const validIds = new Set(request.pageContext.elements.map((e) => e.id));

  for (const action of plan.actions) {
    if (action.type === 'click' || action.type === 'type' || action.type === 'select_option') {
      if (request.pageContext.restricted) {
        return `Action "${action.type}" is not allowed on a restricted page; use navigate, open_tab, or switch_tab instead.`;
      }
      if (!validIds.has(action.elementId)) {
        const available = Array.from(validIds).slice(0, 30).join(', ');
        return `Referenced elementId=${action.elementId} does not exist in pageContext.elements. Available IDs: [${available}].`;
      }
    }
  }
  return null;
}

export class AgentPlannerGraph {
  private readonly promptBuilder = new PromptBuilder();

  constructor(
    private readonly chatModel: BaseChatModel,
    private readonly providerName: string,
  ) {}

  private buildCompiledGraph() {
    const schema =
      this.providerName === 'groq'
        ? StructuredAgentOutputNullableZodSchema
        : StructuredAgentOutputZodSchema;
    const structuredModel = this.chatModel.withStructuredOutput(schema, {
      name: 'clickme_agent_plan',
    });

    const prepareContext = async (state: GraphState) => {
      return {
        systemPrompt: this.promptBuilder.buildSystemInstruction(),
        userPrompt: this.promptBuilder.buildUserPrompt(state.request),
        feedback: null,
        validationError: null,
        attempts: 0,
      };
    };

    const planStep = async (state: GraphState) => {
      const promptWithFeedback = state.feedback
        ? `${state.userPrompt}\n\nCORRECTION REQUIRED:\n${state.feedback}`
        : state.userPrompt;

      const raw = await structuredModel.invoke([
        new SystemMessage(state.systemPrompt),
        new HumanMessage(promptWithFeedback),
      ]);

      try {
        const plan = parseAgentResponse(raw);
        return {
          plan,
          validationError: null,
          attempts: state.attempts + 1,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          plan: null,
          validationError: `Schema validation error: ${msg}`,
          feedback: `Your previous JSON had invalid/missing action fields (${msg}). Provide all required fields (e.g. tabId for switch_tab, elementId for click/type, url for navigate/open_tab).`,
          attempts: state.attempts + 1,
        };
      }
    };

    const validatePlan = async (state: GraphState) => {
      if (!state.plan) {
        return {
          validationError: state.validationError ?? 'Model did not produce a valid plan.',
          feedback: state.feedback ?? 'Return a valid JSON plan matching the schema.',
        };
      }

      const invalidRef = findInvalidElementReference(state.plan, state.request);
      if (invalidRef) {
        return {
          validationError: invalidRef,
          feedback: invalidRef,
        };
      }

      return {
        validationError: null,
        feedback: null,
      };
    };

    const routeAfterValidation = (state: GraphState): 'retry' | 'finish' => {
      if (state.validationError && state.attempts < 2) {
        return 'retry';
      }
      return 'finish';
    };

    return new StateGraph(AgentGraphState)
      .addNode('prepareContext', prepareContext)
      .addNode('planStep', planStep)
      .addNode('validatePlan', validatePlan)
      .addEdge(START, 'prepareContext')
      .addEdge('prepareContext', 'planStep')
      .addEdge('planStep', 'validatePlan')
      .addConditionalEdges('validatePlan', routeAfterValidation, {
        retry: 'planStep',
        finish: END,
      })
      .compile();
  }

  async invoke(
    request: AgentRequestPayload,
    options: PlanExecutionOptions = {},
  ): Promise<AgentResponse> {
    const graph = this.buildCompiledGraph();
    const result = await graph.invoke(
      {
        request,
        systemPrompt: '',
        userPrompt: '',
        feedback: null,
        plan: null,
        validationError: null,
        attempts: 0,
      },
      {
        callbacks: options.callbacks,
        runName: options.runName ?? `clickme-langgraph-${this.providerName}`,
        tags: options.tags ?? ['clickme', 'langgraph', this.providerName],
        metadata: {
          provider: this.providerName,
          url: request.pageContext.url,
          historyLength: request.history.length,
          ...(options.metadata ?? {}),
        },
      },
    );

    if (!result.plan) {
      throw new Error(result.validationError ?? 'LangGraph failed to produce a plan');
    }
    return result.plan;
  }
}
