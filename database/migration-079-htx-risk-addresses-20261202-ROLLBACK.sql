-- ROLLBACK 079：删除本迁移补入的 2 个 HTX 风险地址种子行（070 的 7 行不动）。
DELETE FROM explorer_risk_addresses WHERE address IN (
  '0x9be5b8a7314552fa47feb1355cd5b4adc7bb7516',
  '0xdaa4393013f359fd63a133a3b893d311aba4e471'
);
