export type FeedbackCategory = 'bug' | 'feature' | 'permission' | 'other';
export type FeedbackStatus = 'open' | 'replied' | 'closed';
export interface FeedbackImage {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    url: string;
}
export interface FeedbackItem {
    id: string;
    userId: string;
    username: string;
    displayName: string;
    category: FeedbackCategory;
    title: string;
    content: string;
    images: FeedbackImage[];
    status: FeedbackStatus;
    adminReply?: string;
    adminReplyBy?: string;
    adminReplyAt?: number;
    closedBy?: string;
    closedAt?: number;
    createdAt: number;
    updatedAt: number;
}
export interface CreateFeedbackInput {
    userId: string;
    username: string;
    displayName: string;
    category?: FeedbackCategory;
    title: string;
    content: string;
    images?: Array<{
        dataUrl: string;
    }>;
}
export declare class FeedbackStore {
    readonly filePath: string;
    readonly uploadsDir: string;
    private data;
    private writeChain;
    constructor(storePath: string);
    load(): Promise<void>;
    private persist;
    listAll(): FeedbackItem[];
    listByUser(userId: string): FeedbackItem[];
    getById(id: string): FeedbackItem | undefined;
    countOpen(): number;
    create(input: CreateFeedbackInput): Promise<FeedbackItem>;
    reply(id: string, input: {
        reply: string;
        actorUsername: string;
    }): Promise<FeedbackItem>;
    setStatus(id: string, status: FeedbackStatus, actorUsername: string): Promise<FeedbackItem>;
    resolveImageFile(feedbackId: string, filename: string): {
        item: FeedbackItem;
        image: FeedbackImage;
        filePath: string;
    } | undefined;
}
