# 16 家加密赌场官网原生中文页面统计

核实时间：2026-11-28
官网地址来源：JB8.ai 线上 D1 `platforms` 表 `official_url`（BK8 按用户决定用 bk8.io 国际站）
核实方式：browser.open 直接打开官网首页及中文路径 + 语言切换器核查；打不开/JS 拦截的用 browser.search 辅助；仍无法确认的标"待核实"，不猜不编。
用途：赌场内容丰富化的基础数据，只统计、不写进站内。

## 结论表

| 赌场 | 官网地址 | 有原生中文 | 中文入口 | 备注 |
|---|---|---|---|---|
| BC.GAME | https://bc.game | 是 | https://bc.game/zh/ | 简体中文，全站翻译；无需登录；抓取时页脚提示抓取方 IP（US）地区不在服务范围，但中文页本身可正常加载；个别第三方游戏名保留繁体字（如"異型獵人"），属游戏原名 |
| Stake | https://stake.com | 是 | https://stake.com/zh | 简体中文；无需登录；站为 JS 重渲染，抓取文本较少，但 /zh 返回的标题、副标题及游戏区文案均为原生简体中文 |
| Shuffle | https://shuffle.com | 是 | https://shuffle.com/zh | 简体中文，全站翻译（游戏库、奖金、VIP、FAQ 均已翻译）；无需登录 |
| Thrill | https://thrill.com | 待核实 | 未确认 | 官网首页被安全检查（JS 挑战）拦截，/zh 抓取无内容；第三方评测说法冲突（多家列中文为支持语言，另有评测称仅英文、西语待上线，或非英语语种仅菜单翻译）；需实机浏览器复核 |
| BK8 | https://bk8.io | 待核实 | 未确认 | 本轮未能完成核实，需另行核查（建议实机浏览器） |
| BetFury | https://betfury.com | 待核实 | 未确认 | 本轮未能完成核实，需另行核查（建议实机浏览器） |
| Betpanda | https://betpanda.io | 待核实 | 未确认 | 本轮未能完成核实，需另行核查（建议实机浏览器） |
| Rainbet | https://rainbet.com | 待核实 | 未确认 | 本轮未能完成核实，需另行核查（建议实机浏览器） |
| Cloudbet | https://www.cloudbet.com | 待核实 | 未找到可用入口（/zh/、/zh-cn/ 均 404） | 第三方评测说法冲突：多家评测列出 Simplified Chinese，但 Cloudbet 官方 2025 Press Kit 的网站语言列表中无中文；官网屏蔽中国内地/香港/澳门 |
| Dexsport | https://dexsport.io | 是 | https://dexsport.io/zh | 简体中文，全站首页内容均为中文；个别词条疑似机翻痕迹（如 Live 译作"生活"），但为官网原生语言路径，非浏览器机翻 |
| Roobet | https://roobet.com | 部分 | https://roobet.com/zh（/zh-CN 抓取失败） | /zh 路径存在且页面标题为中文"Roobet 加密赌场 \| 最佳比特币赌场和在线老虎机"，但抓取到的正文为英文；多家第三方评测均列出中文、称可从左侧菜单切换语言；未能亲眼确认中文正文，标"部分" |
| Duelbits | https://duelbits.io | 是 | https://duelbits.io/zh-Hans | 简体中文，促销区全文中文；注意 /zh 路径不存在（返回中文 404 页"看起来你迷路了！"），正确入口是 /zh-Hans |
| Rollbit | https://rollbit.com | 否 | 无 | 简体/繁体均无；/zh/ 打开仍为全英文界面，多家评测均列"仅英文"；无需登录即可查看 |
| Gamdom | https://gamdom.com | 是 | https://gamdom.com/zh-cn/ | 简体中文，全站内容已翻译（标题、正文、FAQ 均为中文）；个别游戏名/术语（如 Plinko、Redeem code）仍保留英文；另有繁体中文选项；无需登录 |
| Sportsbet.io | https://sportsbet.io | 是 | 站内语言切换器选"中文" | 简体中文（评测列"中文（中国）"）；多家独立评测一致列中文为官网语言之一；直接验证受限：/zh/ 抓取到的为英文 SEO 文本（2025 年缓存），/zh-cn 403，未能直接确认具体中文路径 URL；无需登录即可浏览 |
| FortuneJack | https://fortunejack.com | 否 | 无 | 首页为英文，未见中文切换器；/zh/ 返回 503；2026 年多家评测所列完整语言表均无中文，另有评测明确称"仅英文"；仅一家较旧来源曾列中文，属冲突信息，未采信；另有来源称其不接受中国等地区玩家 |

## 汇总

- 有原生中文：7 家（BC.GAME、Stake、Shuffle、Dexsport、Duelbits、Gamdom、Sportsbet.io，均为简体中文）
- 无原生中文：2 家（Rollbit、FortuneJack）
- 部分：1 家（Roobet）
- 待核实：6 家（Thrill、Cloudbet、BK8、BetFury、Betpanda、Rainbet）

## 说明

- 只做调研，未改代码、未写数据库。
- 6 家"待核实"中，Thrill 与 Cloudbet 是核实过但证据冲突/无法确认；BK8、BetFury、Betpanda、Rainbet 四家本轮未能完成核实，建议用实机浏览器另行核查后再定。
- 语言版本可能随官网改版变化，引用前请以官网实时状态为准。
