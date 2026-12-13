import { type ClientTenantUser } from './api.ts';
export interface AccountSettingsCardProps {
    /** 若调用方已获取当前用户，可直接传入避免重复请求 */
    user?: ClientTenantUser | null;
    /** 可选附加说明文案 */
    description?: string;
    /** 'inline' 用于原生通用设置分组内部（无嵌套边框）；'card' 用于独立卡片 */
    variant?: 'card' | 'inline';
}
/**
 * 嵌入 DSH 原生设置页（通用设置 / 账号与多租户）的当前登录账号行组件，
 * 提供账号信息展示、修改密码与退出登录，不再占用侧边栏左下角空间。
 */
export declare function AccountSettingsCard(props?: AccountSettingsCardProps): import("react").JSX.Element | null;
/** 保持兼容导出 */
export declare const UserBadge: typeof AccountSettingsCard;
