import { LangChainTracer } from '@langchain/core/tracers/tracer_langchain';
import { Client } from 'langsmith';

export interface LangSmithConfig {
  enabled?: boolean;
  apiKey?: string;
  projectName?: string;
  endpoint?: string;
  metadata?: Record<string, unknown>;
  tags?: string[];
}

export interface LangSmithObservability {
  enabled: boolean;
  tracer: LangChainTracer | null;
  client: Client | null;
  flush: () => Promise<void>;
}

export function createLangSmithObservability(config: LangSmithConfig): LangSmithObservability {
  const enabled = Boolean(config.enabled && config.apiKey?.trim());
  if (!enabled) {
    return {
      enabled: false,
      tracer: null,
      client: null,
      flush: async () => {},
    };
  }

  const client = new Client({
    apiKey: config.apiKey?.trim(),
    apiUrl: config.endpoint?.trim() || 'https://api.smith.langchain.com',
  });

  const tracer = new LangChainTracer({
    client,
    projectName: config.projectName?.trim() || 'clickme-agent',
    metadata: config.metadata,
    tags: config.tags,
  });

  return {
    enabled: true,
    tracer,
    client,
    flush: () => client.awaitPendingTraceBatches(),
  };
}
