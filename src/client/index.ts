import type { Context } from '@deepseek-ai/cordis'
import { AdminPanel } from './AdminPanel.tsx'
import { LoginOverlay } from './LoginOverlay.tsx'
import { SetupCard } from './SetupCard.tsx'
import { UserBadge } from './UserBadge.tsx'

export const name = 'dsh-multi-tenancy'
export const inject = ['slots'] as const

interface SlotsServiceLike {
  inject(slotName: string, callback: () => void): void
  register(options: Record<string, unknown>, component: unknown): () => void
}

export function apply(ctx: Context): void {
  try {
    const slots = (ctx as unknown as { slots?: SlotsServiceLike }).slots
    if (!slots) return

    // 1. 侧边栏底部：当前用户标识 + 修改密码 + 退出登录
    slots.inject('sidebar.footer.action', () => {
      slots.register(
        {
          slot: 'sidebar.footer.action',
          id: 'multi-tenancy-user-badge',
          order: 100,
        },
        UserBadge,
      )
    })

    // 2. 全局浮层：已启用多租户但未登录时弹出模态登录框（兼容 Desktop 与 Web 端）
    slots.inject('shell.overlay', () => {
      slots.register(
        {
          slot: 'shell.overlay',
          id: 'multi-tenancy-login-overlay',
          order: 100,
        },
        LoginOverlay,
      )
    })

    // 3. 始终挂载设置页与插件配置卡片（组件内按 /auth/status 动态呈现初始化向导 / 管理台 / 权限提示）
    slots.inject('settings.section', () => {
      slots.register(
        {
          slot: 'settings.section',
          id: 'multi-tenancy-admin',
          order: 45,
          label: () => '多租户与权限',
        },
        AdminPanel,
      )
    })

    slots.inject('settings.plugin.item', () => {
      slots.register(
        {
          slot: 'settings.plugin.item',
          key: 'multi-tenancy',
          id: 'multi-tenancy-setup-card',
        },
        SetupCard,
      )
    })
  } catch (error) {
    // 遵循 dsh-plugin-dev-guide all-or-nothing boot 防护：客户端插件初始化失败不阻塞整页渲染
    console.error('[dsh-multi-tenancy/client] init failed:', error)
  }
}
