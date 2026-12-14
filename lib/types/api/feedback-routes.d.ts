import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FeedbackStore } from '../store/feedback-store.ts';
import type { TenantUser } from '../store/types.ts';
export declare const FEEDBACK_API_BASE_PATH = "/plugins/dsh-multi-tenancy/feedback";
export interface FeedbackRoutesDeps {
    feedbackStore: FeedbackStore;
    authenticateRequest: (req: IncomingMessage) => TenantUser | undefined;
}
export declare function createFeedbackApiHandler(deps: FeedbackRoutesDeps): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
