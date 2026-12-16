export type MessageType = 'PING' | 'ACTION_REQUEST' | 'ACTION_RESULT';

export interface ExtensionMessage<TPayload = unknown> {
  type: MessageType;
  payload: TPayload;
}
