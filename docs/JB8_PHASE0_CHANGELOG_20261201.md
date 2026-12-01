# JB8.ai Phase 0 / 首轮补丁变更记录

1. `app/admin/content/page.tsx`：实现真正拖放排序，保留上下移按钮。
2. `lib/admin.ts`、`app/admin/chains/page.tsx`、`app/api/admin/chains/route.ts`、`app/api/blockchain/chains/route.ts`、`components/explorer/SearchSuggestions.tsx`、`lib/chains/config.ts`、`lib/chains/types.ts`：更正 21 链数量的过期注释/菜单说明。
3. `lib/auth.ts`：更正 PBKDF2 迭代次数注释（实际代码为 100000）。
4. 新增 `docs/JB8_PHASE0_AUDIT_20261201.md` 和本变更记录。

未改：D1、生产环境、staging 数据、密钥、广告投放、六维业务数据、SEO 情报业务逻辑。
