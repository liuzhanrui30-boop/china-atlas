import type {KnowId} from './knowHowIndex';

/** The older topic names, still used by saved chats and checklist buttons. */
export const topicGuide = {Payments: 'pay-setup', Connectivity: 'internet', Transport: 'trains', Arrival: 'arrival-card'} as const satisfies Record<string, KnowId>;
