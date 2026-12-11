import type { Context } from '@deepseek-ai/cordis';
import { Config, type MultiTenancyConfig } from './config.ts';
export declare const name = "multi-tenancy";
export declare const inject: string[];
export { Config };
export declare function apply(rawCtx: Context, rawConfig?: Partial<MultiTenancyConfig>): Promise<void>;
