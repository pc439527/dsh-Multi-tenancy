export interface UsageTrendItem {
    date: string;
    requests: number;
    totalTokens: number;
}
interface UsageTrendChartProps {
    title: string;
    series: UsageTrendItem[];
}
export declare function UsageTrendChart({ title, series }: UsageTrendChartProps): import("react").JSX.Element | null;
export {};
