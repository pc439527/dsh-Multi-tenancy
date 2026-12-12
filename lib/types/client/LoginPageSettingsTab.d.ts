import { type LoginPageConfig } from './api.ts';
interface LoginPageSettingsTabProps {
    initialConfig: LoginPageConfig;
    onSaved: (saved: LoginPageConfig) => void;
    onError: (msg: string) => void;
    onNotice: (msg: string) => void;
}
export declare function LoginPageSettingsTab({ initialConfig, onSaved, onError, onNotice, }: LoginPageSettingsTabProps): import("react").JSX.Element;
export {};
