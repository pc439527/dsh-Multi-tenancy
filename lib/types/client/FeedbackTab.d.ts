export declare function SubUserFeedbackTab(): import("react").JSX.Element;
interface AdminFeedbackTabProps {
    onOpenCountChange?: (count: number) => void;
    onError: (msg: string) => void;
    onNotice: (msg: string) => void;
}
export declare function AdminFeedbackTab({ onOpenCountChange, onError, onNotice }: AdminFeedbackTabProps): import("react").JSX.Element;
export {};
