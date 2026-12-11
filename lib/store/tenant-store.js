import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { hashPassword, verifyPassword } from "./password.js";
import { DEFAULT_USER_QUOTA, } from "./types.js";
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{2,48}$/;
function todayKey(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
function monthPrefix(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-`;
}
function createEmptyStore() {
    return {
        version: 1,
        signingSecret: randomBytes(32).toString('base64url'),
        users: {},
        sessionOwners: {},
        workspaceOwners: {},
        dailyUsage: {},
    };
}
export class TenantStore {
    filePath;
    data = createEmptyStore();
    writeQueue = Promise.resolve();
    loaded = false;
    constructor(filePath) {
        this.filePath = filePath;
    }
    async load() {
        try {
            const raw = await readFile(this.filePath, 'utf8');
            const parsed = JSON.parse(raw);
            if (parsed && parsed.version === 1 && typeof parsed.signingSecret === 'string' && parsed.users) {
                this.data = {
                    version: 1,
                    signingSecret: parsed.signingSecret,
                    ...(typeof parsed.enabledOverride === 'boolean' ? { enabledOverride: parsed.enabledOverride } : {}),
                    users: parsed.users ?? {},
                    sessionOwners: parsed.sessionOwners ?? {},
                    workspaceOwners: parsed.workspaceOwners ?? {},
                    dailyUsage: parsed.dailyUsage ?? {},
                };
            }
            else {
                this.data = createEmptyStore();
                await this.persist();
            }
        }
        catch (error) {
            const code = error?.code;
            if (code === 'ENOENT') {
                this.data = createEmptyStore();
                await this.persist();
            }
            else {
                throw error;
            }
        }
        this.loaded = true;
    }
    get isLoaded() {
        return this.loaded;
    }
    getSigningSecret() {
        return Buffer.from(this.data.signingSecret, 'base64url');
    }
    getEnabledOverride() {
        return this.data.enabledOverride;
    }
    async setEnabledOverride(enabled) {
        this.data.enabledOverride = enabled;
        await this.persist();
    }
    hasAnyAdmin() {
        return Object.values(this.data.users).some((u) => u.role === 'admin' && !u.disabled);
    }
    hasAnyUser() {
        return Object.keys(this.data.users).length > 0;
    }
    listUsers() {
        return Object.values(this.data.users).sort((a, b) => a.createdAt - b.createdAt);
    }
    getUserById(userId) {
        return this.data.users[userId];
    }
    getUserByUsername(username) {
        const normalized = username.trim().toLowerCase();
        return Object.values(this.data.users).find((u) => u.username.toLowerCase() === normalized);
    }
    authenticate(username, password) {
        const user = this.getUserByUsername(username);
        if (!user || user.disabled)
            return undefined;
        if (!verifyPassword(password, user.passwordHash))
            return undefined;
        return user;
    }
    async createUser(input) {
        const username = input.username.trim();
        if (!USERNAME_PATTERN.test(username)) {
            throw new Error('用户名仅支持 2-48 位字母、数字、点、下划线或短横线');
        }
        if (this.getUserByUsername(username)) {
            throw new Error(`用户名 "${username}" 已存在`);
        }
        const role = input.role ?? 'user';
        const now = Date.now();
        const user = {
            id: randomUUID(),
            username,
            displayName: (input.displayName ?? '').trim() || username,
            passwordHash: hashPassword(input.password),
            role,
            disabled: false,
            tokenVersion: 1,
            allowedModels: [...(input.allowedModels ?? [])],
            ...(input.defaultModel ? { defaultModel: input.defaultModel } : {}),
            allowedPlugins: [...(input.allowedPlugins ?? [])],
            allowedTools: [...(input.allowedTools ?? [])],
            deniedTools: [...(input.deniedTools ?? [])],
            allowShell: input.allowShell ?? (role === 'admin'),
            ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
            ...(input.workspaceDir ? { workspaceDir: input.workspaceDir } : {}),
            quota: {
                dailyRequests: input.quota?.dailyRequests ?? DEFAULT_USER_QUOTA.dailyRequests,
                dailyTokens: input.quota?.dailyTokens ?? DEFAULT_USER_QUOTA.dailyTokens,
                monthlyTokens: input.quota?.monthlyTokens ?? DEFAULT_USER_QUOTA.monthlyTokens,
            },
            createdAt: now,
            updatedAt: now,
        };
        this.data.users[user.id] = user;
        if (user.workspaceId) {
            this.data.workspaceOwners[user.workspaceId] = user.id;
        }
        await this.persist();
        return user;
    }
    async updateUser(userId, patch) {
        const existing = this.data.users[userId];
        if (!existing)
            throw new Error('用户不存在');
        // 防止禁用或降级最后一个活跃管理员
        const activeAdmins = Object.values(this.data.users).filter((u) => u.role === 'admin' && !u.disabled);
        const isLastActiveAdmin = activeAdmins.length === 1 && activeAdmins[0]?.id === userId;
        if (isLastActiveAdmin && (patch.disabled === true || patch.role === 'user')) {
            throw new Error('无法禁用或降级最后一个管理员账号');
        }
        let bumpTokenVersion = false;
        if (patch.password !== undefined && patch.password.length > 0) {
            existing.passwordHash = hashPassword(patch.password);
            bumpTokenVersion = true;
        }
        if (patch.disabled !== undefined && patch.disabled !== existing.disabled) {
            existing.disabled = patch.disabled;
            if (patch.disabled)
                bumpTokenVersion = true;
        }
        if (patch.displayName !== undefined) {
            existing.displayName = patch.displayName.trim() || existing.username;
        }
        if (patch.role !== undefined)
            existing.role = patch.role;
        if (patch.allowedModels !== undefined)
            existing.allowedModels = [...patch.allowedModels];
        if (patch.defaultModel !== undefined) {
            existing.defaultModel = patch.defaultModel || undefined;
        }
        if (patch.allowedPlugins !== undefined)
            existing.allowedPlugins = [...patch.allowedPlugins];
        if (patch.allowedTools !== undefined)
            existing.allowedTools = [...patch.allowedTools];
        if (patch.deniedTools !== undefined)
            existing.deniedTools = [...patch.deniedTools];
        if (patch.allowShell !== undefined)
            existing.allowShell = patch.allowShell;
        if (patch.workspaceId !== undefined) {
            existing.workspaceId = patch.workspaceId || undefined;
            if (existing.workspaceId) {
                this.data.workspaceOwners[existing.workspaceId] = userId;
            }
        }
        if (patch.workspaceDir !== undefined) {
            existing.workspaceDir = patch.workspaceDir || undefined;
        }
        if (patch.quota !== undefined) {
            existing.quota = {
                dailyRequests: patch.quota.dailyRequests ?? existing.quota.dailyRequests,
                dailyTokens: patch.quota.dailyTokens ?? existing.quota.dailyTokens,
                monthlyTokens: patch.quota.monthlyTokens ?? existing.quota.monthlyTokens,
            };
        }
        if (bumpTokenVersion) {
            existing.tokenVersion += 1;
        }
        existing.updatedAt = Date.now();
        await this.persist();
        return existing;
    }
    async revokeUserSessions(userId) {
        const existing = this.data.users[userId];
        if (!existing)
            throw new Error('用户不存在');
        existing.tokenVersion += 1;
        existing.updatedAt = Date.now();
        await this.persist();
        return existing;
    }
    async deleteUser(userId) {
        const existing = this.data.users[userId];
        if (!existing)
            throw new Error('用户不存在');
        const activeAdmins = Object.values(this.data.users).filter((u) => u.role === 'admin' && !u.disabled);
        if (activeAdmins.length === 1 && activeAdmins[0]?.id === userId) {
            throw new Error('无法删除最后一个管理员账号');
        }
        delete this.data.users[userId];
        await this.persist();
    }
    // ---- Session & Workspace Ownership ----
    getSessionOwner(sessionId) {
        return this.data.sessionOwners[sessionId];
    }
    async bindSessionOwner(sessionId, userId) {
        if (this.data.sessionOwners[sessionId] === userId)
            return;
        this.data.sessionOwners[sessionId] = userId;
        await this.persist();
    }
    listSessionIdsForUser(userId) {
        const ids = [];
        for (const [sessionId, ownerId] of Object.entries(this.data.sessionOwners)) {
            if (ownerId === userId)
                ids.push(sessionId);
        }
        return ids;
    }
    getWorkspaceOwner(workspaceId) {
        return this.data.workspaceOwners[workspaceId];
    }
    async bindWorkspaceOwner(workspaceId, userId) {
        if (this.data.workspaceOwners[workspaceId] === userId)
            return;
        this.data.workspaceOwners[workspaceId] = userId;
        await this.persist();
    }
    listWorkspaceIdsForUser(userId) {
        const ids = new Set();
        const user = this.data.users[userId];
        if (user?.workspaceId)
            ids.add(user.workspaceId);
        for (const [workspaceId, ownerId] of Object.entries(this.data.workspaceOwners)) {
            if (ownerId === userId)
                ids.add(workspaceId);
        }
        return [...ids];
    }
    // ---- Usage & Quota ----
    getUsageSummary(userId, now = new Date()) {
        const userDaily = this.data.dailyUsage[userId] ?? {};
        const today = todayKey(now);
        const daily = userDaily[today] ?? { requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 };
        const prefix = monthPrefix(now);
        let monthlyTokens = 0;
        for (const [day, bucket] of Object.entries(userDaily)) {
            if (day.startsWith(prefix)) {
                monthlyTokens += bucket.totalTokens;
            }
        }
        return { daily, monthlyTokens };
    }
    async recordUsage(userId, inputTokens, outputTokens, now = new Date()) {
        const day = todayKey(now);
        const userDaily = (this.data.dailyUsage[userId] ??= {});
        const bucket = (userDaily[day] ??= {
            requests: 0,
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
        });
        const safeIn = Math.max(0, Math.floor(inputTokens));
        const safeOut = Math.max(0, Math.floor(outputTokens));
        bucket.requests += 1;
        bucket.inputTokens += safeIn;
        bucket.outputTokens += safeOut;
        bucket.totalTokens += safeIn + safeOut;
        await this.persist();
    }
    /** 确保从插件配置中初始化首个管理员（幂等，仅在尚无任何管理员时触发） */
    async ensureBootstrapAdmin(username, password) {
        if (this.hasAnyAdmin())
            return undefined;
        const cleanUser = username.trim();
        if (!cleanUser || !password)
            return undefined;
        return this.createUser({
            username: cleanUser,
            password,
            displayName: '系统管理员',
            role: 'admin',
            allowShell: true,
        });
    }
    persist() {
        const task = this.writeQueue.then(async () => {
            await mkdir(dirname(this.filePath), { recursive: true });
            const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
            await writeFile(tempPath, JSON.stringify(this.data, null, 2), 'utf8');
            await rename(tempPath, this.filePath);
        });
        this.writeQueue = task.catch(() => { });
        return task;
    }
}
