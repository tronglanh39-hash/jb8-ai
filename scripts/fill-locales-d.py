#!/usr/bin/env python3
"""补齐 JB8.ai 语言文件缺失项 + D 组新增键（search 链选择、community、explorer、reviews、comments）。

来源：locales/zh-CN.json 为基准；缺失的 9 个键按 V3.2 D4（分类标题固定英文）
与各语言现有译法补齐；新增键为 D 组功能（搜索链选择、浏览器详情、平台评
分评论、资讯评论）的界面文案。运行后用 git diff 核查。
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"]

# 缺失键（仅 en/ko/ja/th/es/fr/zh-TW 缺，ar 已齐全；以 zh-CN 值为基准翻译）
FILL = {
    "footer.community": {
        "zh-TW": "社區生態", "en": "Community", "ko": "커뮤니티",
        "ja": "コミュニティ", "th": "ชุมชน", "es": "Comunidad",
        "fr": "Communauté",
    },
    "footer.legal": {
        "zh-TW": "法律資訊", "en": "Legal", "ko": "법률 정보",
        "ja": "法的情報", "th": "ข้อมูลกฎหมาย", "es": "Información legal",
        "fr": "Informations légales",
    },
    "footer.rights": {
        "zh-TW": "版權所有", "en": "All rights reserved", "ko": "판권 소유",
        "ja": "版権所有", "th": "สงวนลิขสิทธิ์",
        "es": "Todos los derechos reservados", "fr": "Tous droits réservés",
    },
    "home.casinoTrack": {k: "Crypto Casino" for k in LOCALES if k != "zh-CN"},
    "home.cexTrack": {k: "Crypto CEX" for k in LOCALES if k != "zh-CN"},
    "home.community": {
        "zh-TW": "社區生態", "en": "Community", "ko": "커뮤니티",
        "ja": "コミュニティ", "th": "ชุมชน", "es": "Comunidad",
        "fr": "Communauté",
    },
    "home.dexTrack": {k: "Chain DEX" for k in LOCALES if k != "zh-CN"},
    "home.funSites": {
        "zh-TW": "趣站展示", "en": "Fun Sites", "ko": "펀 사이트",
        "ja": "おすすめサイト", "th": "ไซต์แนะนำ", "es": "Sitios destacados",
        "fr": "Sites à découvrir",
    },
    "home.news": {
        "zh-TW": "資訊 / 公告", "en": "News & Announcements",
        "ko": "뉴스 / 공지", "ja": "ニュース / お知らせ",
        "th": "ข่าว / ประกาศ", "es": "Noticias y avisos",
        "fr": "Actualités et annonces",
    },
}

# D 组新增键：{section.key: {locale: text}}
NEW = {
    "search.chain": {
        "zh-CN": "链", "zh-TW": "鏈", "en": "Chain", "ko": "체인",
        "ja": "チェーン", "ar": "السلسلة", "th": "เชน", "es": "Cadena",
        "fr": "Chaîne",
    },
    "search.auto": {
        "zh-CN": "自动识别", "zh-TW": "自動識別", "en": "Auto-detect",
        "ko": "자동 인식", "ja": "自動認識", "ar": "تعرّف تلقائي",
        "th": "ตรวจจับอัตโนมัติ", "es": "Detección automática",
        "fr": "Détection auto",
    },
    "search.siteSearch": {
        "zh-CN": "全站搜索", "zh-TW": "全站搜尋", "en": "Site search",
        "ko": "전체 검색", "ja": "サイト内検索", "ar": "بحث في الموقع",
        "th": "ค้นหาทั้งเว็บไซต์", "es": "Búsqueda en el sitio",
        "fr": "Recherche sur le site",
    },
    "search.ambiguousEthBsc": {
        "zh-CN": "0x 地址在 ETH 与 BSC 上格式相同，请选择链，或提交后在结果页选择。",
        "zh-TW": "0x 位址在 ETH 與 BSC 上格式相同，請選擇鏈，或提交後在結果頁選擇。",
        "en": "A 0x address has the same format on ETH and BSC. Please pick a chain, or choose one on the results page.",
        "ko": "0x 주소는 ETH와 BSC에서 형식이 동일합니다. 체인을 선택하거나 결과 페이지에서 선택하세요.",
        "ja": "0x アドレスは ETH と BSC で形式が同じです。チェーンを選択するか、結果ページで選択してください。",
        "ar": "عنوان 0x له الصيغة نفسها في ETH وBSC. يرجى اختيار السلسلة أو اختيارها في صفحة النتائج.",
        "th": "ที่อยู่ 0x มีรูปแบบเดียวกันบน ETH และ BSC โปรดเลือกเชน หรือเลือกในหน้าผลลัพธ์",
        "es": "Una dirección 0x tiene el mismo formato en ETH y BSC. Elige una cadena o selecciónala en la página de resultados.",
        "fr": "Une adresse 0x a le même format sur ETH et BSC. Choisissez une chaîne, ou sélectionnez-la sur la page de résultats.",
    },
    "community.note": {
        "zh-CN": "仅展示后台已配置链接并启用的社区。",
        "zh-TW": "僅展示後台已設定連結並啟用的社群。",
        "en": "Only communities with a configured link and enabled in the admin panel are shown.",
        "ko": "백그라운드에서 링크가 설정되고 활성화된 커뮤니티만 표시됩니다.",
        "ja": "管理画面でリンクが設定され、有効化されたコミュニティのみ表示されます。",
        "ar": "يتم عرض المجتمعات التي تم تكوين روابطها وتفعيلها في لوحة الإدارة فقط.",
        "th": "แสดงเฉพาะชุมชนที่มีลิงก์ที่กำหนดค่าและเปิดใช้งานในแผงผู้ดูแลเท่านั้น",
        "es": "Solo se muestran las comunidades con enlace configurado y habilitado en el panel de administración.",
        "fr": "Seules les communautés dont le lien est configuré et activé dans l'administration sont affichées.",
    },
    "explorer.latestBlock": {
        "zh-CN": "最新区块", "zh-TW": "最新區塊", "en": "Latest block",
        "ko": "최신 블록", "ja": "最新ブロック", "ar": "أحدث كتلة",
        "th": "บล็อกล่าสุด", "es": "Último bloque", "fr": "Dernier bloc",
    },
    "explorer.latestTx": {
        "zh-CN": "最新交易", "zh-TW": "最新交易", "en": "Latest transaction",
        "ko": "최신 트랜잭션", "ja": "最新トランザクション",
        "ar": "أحدث معاملة", "th": "ธุรกรรมล่าสุด",
        "es": "Última transacción", "fr": "Dernière transaction",
    },
    "explorer.networkStatus": {
        "zh-CN": "网络状态", "zh-TW": "網路狀態", "en": "Network status",
        "ko": "네트워크 상태", "ja": "ネットワーク状態", "ar": "حالة الشبكة",
        "th": "สถานะเครือข่าย", "es": "Estado de la red",
        "fr": "État du réseau",
    },
    "explorer.statusOk": {
        "zh-CN": "正常", "zh-TW": "正常", "en": "OK", "ko": "정상",
        "ja": "正常", "ar": "طبيعي", "th": "ปกติ", "es": "Correcto",
        "fr": "OK",
    },
    "explorer.statusDegraded": {
        "zh-CN": "不稳定", "zh-TW": "不穩定", "en": "Degraded",
        "ko": "불안정", "ja": "不安定", "ar": "غير مستقر",
        "th": "ไม่เสถียร", "es": "Degradado", "fr": "Dégradé",
    },
    "explorer.statusDisabled": {
        "zh-CN": "已停用", "zh-TW": "已停用", "en": "Disabled",
        "ko": "비활성화됨", "ja": "無効化", "ar": "معطّل",
        "th": "ปิดใช้งาน", "es": "Deshabilitado", "fr": "Désactivé",
    },
    "explorer.statusUnknown": {
        "zh-CN": "暂无", "zh-TW": "暫無", "en": "Unavailable",
        "ko": "사용 불가", "ja": "利用不可", "ar": "غير متاح",
        "th": "ไม่พร้อมใช้งาน", "es": "No disponible",
        "fr": "Indisponible",
    },
    "explorer.copy": {
        "zh-CN": "复制", "zh-TW": "複製", "en": "Copy", "ko": "복사",
        "ja": "コピー", "ar": "نسخ", "th": "คัดลอก", "es": "Copiar",
        "fr": "Copier",
    },
    "explorer.copied": {
        "zh-CN": "已复制", "zh-TW": "已複製", "en": "Copied",
        "ko": "복사됨", "ja": "コピーしました", "ar": "تم النسخ",
        "th": "คัดลอกแล้ว", "es": "Copiado", "fr": "Copié",
    },
    "explorer.tokenAssets": {
        "zh-CN": "Token 资产", "zh-TW": "Token 資產", "en": "Token assets",
        "ko": "토큰 자산", "ja": "Token 資産", "ar": "أصول الرموز",
        "th": "สินทรัพย์โทเค็น", "es": "Activos de tokens",
        "fr": "Actifs en tokens",
    },
    "explorer.inbound": {
        "zh-CN": "转入", "zh-TW": "轉入", "en": "Inbound", "ko": "입금",
        "ja": "入金", "ar": "وارد", "th": "เงินเข้า", "es": "Entradas",
        "fr": "Entrées",
    },
    "explorer.outbound": {
        "zh-CN": "转出", "zh-TW": "轉出", "en": "Outbound", "ko": "출금",
        "ja": "出金", "ar": "صادر", "th": "เงินออก", "es": "Salidas",
        "fr": "Sorties",
    },
    "explorer.noData": {
        "zh-CN": "暂无", "zh-TW": "暫無", "en": "Not available",
        "ko": "없음", "ja": "なし", "ar": "غير متاح",
        "th": "ไม่มีข้อมูล", "es": "No disponible", "fr": "Non disponible",
    },
    "explorer.tokenStandard": {
        "zh-CN": "Token 标准", "zh-TW": "Token 標準", "en": "Token standard",
        "ko": "토큰 표준", "ja": "Token 規格", "ar": "معيار الرمز",
        "th": "มาตรฐานโทเค็น", "es": "Estándar de token",
        "fr": "Standard du token",
    },
    "explorer.recentTxNote": {
        "zh-CN": "按最近交易统计，仅供参考",
        "zh-TW": "按最近交易統計，僅供參考",
        "en": "Based on recent transactions, for reference only",
        "ko": "최근 트랜잭션 기준, 참고용입니다",
        "ja": "最近のトランザクションに基づく参考値です",
        "ar": "بناءً على المعاملات الأخيرة، للاسترشاد فقط",
        "th": "อ้างอิงจากธุรกรรมล่าสุดเท่านั้น",
        "es": "Basado en transacciones recientes, solo como referencia",
        "fr": "Basé sur les transactions récentes, à titre indicatif",
    },
    "reviews.title": {
        "zh-CN": "用户评价", "zh-TW": "用戶評價", "en": "User reviews",
        "ko": "사용자 리뷰", "ja": "ユーザーレビュー",
        "ar": "تقييمات المستخدمين", "th": "รีวิวจากผู้ใช้",
        "es": "Reseñas de usuarios", "fr": "Avis des utilisateurs",
    },
    "reviews.average": {
        "zh-CN": "综合评分", "zh-TW": "綜合評分", "en": "Overall rating",
        "ko": "종합 평점", "ja": "総合評価", "ar": "التقييم العام",
        "th": "คะแนนรวม", "es": "Puntuación general",
        "fr": "Note globale",
    },
    "reviews.count": {
        "zh-CN": "有效评价", "zh-TW": "有效評價", "en": "Valid reviews",
        "ko": "유효 리뷰", "ja": "有効なレビュー", "ar": "مراجعات صالحة",
        "th": "รีวิวที่ผ่านการตรวจสอบ", "es": "Reseñas válidas",
        "fr": "Avis validés",
    },
    "reviews.distribution": {
        "zh-CN": "评分分布", "zh-TW": "評分分佈", "en": "Rating breakdown",
        "ko": "평점 분포", "ja": "評価の内訳", "ar": "توزيع التقييمات",
        "th": "การกระจายคะแนน", "es": "Distribución de puntuaciones",
        "fr": "Répartition des notes",
    },
    "reviews.noReviews": {
        "zh-CN": "暂无评价", "zh-TW": "暫無評價", "en": "No reviews yet",
        "ko": "아직 리뷰가 없습니다", "ja": "まだレビューがありません",
        "ar": "لا توجد مراجعات بعد", "th": "ยังไม่มีรีวิว",
        "es": "Aún no hay reseñas", "fr": "Aucun avis pour le moment",
    },
    "reviews.writeTitle": {
        "zh-CN": "写评价", "zh-TW": "寫評價", "en": "Write a review",
        "ko": "리뷰 작성", "ja": "レビューを書く", "ar": "كتابة مراجعة",
        "th": "เขียนรีวิว", "es": "Escribir una reseña",
        "fr": "Écrire un avis",
    },
    "reviews.yourRating": {
        "zh-CN": "你的评分", "zh-TW": "你的評分", "en": "Your rating",
        "ko": "평점", "ja": "あなたの評価", "ar": "تقييمك",
        "th": "คะแนนของคุณ", "es": "Tu puntuación", "fr": "Votre note",
    },
    "reviews.yourReview": {
        "zh-CN": "你的评价", "zh-TW": "你的評價", "en": "Your review",
        "ko": "리뷰 내용", "ja": "レビュー内容", "ar": "مراجعتك",
        "th": "รีวิวของคุณ", "es": "Tu reseña", "fr": "Votre avis",
    },
    "reviews.nickname": {
        "zh-CN": "昵称", "zh-TW": "暱稱", "en": "Nickname", "ko": "닉네임",
        "ja": "ニックネーム", "ar": "الاسم المستعار", "th": "ชื่อเล่น",
        "es": "Apodo", "fr": "Pseudonyme",
    },
    "reviews.nicknamePh": {
        "zh-CN": "请输入昵称", "zh-TW": "請輸入暱稱",
        "en": "Enter a nickname", "ko": "닉네임을 입력하세요",
        "ja": "ニックネームを入力", "ar": "أدخل اسمًا مستعارًا",
        "th": "กรอกชื่อเล่น", "es": "Introduce un apodo",
        "fr": "Saisissez un pseudonyme",
    },
    "reviews.submit": {
        "zh-CN": "提交评价", "zh-TW": "提交評價", "en": "Submit review",
        "ko": "리뷰 제출", "ja": "レビューを送信", "ar": "إرسال المراجعة",
        "th": "ส่งรีวิว", "es": "Enviar reseña", "fr": "Envoyer l'avis",
    },
    "reviews.submitOk": {
        "zh-CN": "提交成功，待审核通过后展示。",
        "zh-TW": "提交成功，待審核通過後展示。",
        "en": "Submitted. It will be shown after review.",
        "ko": "제출되었습니다. 검토 후 표시됩니다.",
        "ja": "送信しました。審査後に表示されます。",
        "ar": "تم الإرسال. ستظهر بعد المراجعة.",
        "th": "ส่งสำเร็จ จะแสดงหลังผ่านการตรวจสอบ",
        "es": "Enviado. Se mostrará tras la revisión.",
        "fr": "Envoyé. Il sera affiché après modération.",
    },
    "reviews.loginNote": {
        "zh-CN": "登录尚未接入（Google / Telegram 待配置），评价以昵称提交，须经审核后展示。",
        "zh-TW": "登入尚未接入（Google / Telegram 待配置），評價以暱稱提交，須經審核後展示。",
        "en": "Sign-in is not connected yet (Google / Telegram pending). Reviews are submitted with a nickname and shown after moderation.",
        "ko": "로그인이 아직 연결되지 않았습니다(Google / Telegram 준비 중). 닉네임으로 제출되며 검토 후 표시됩니다.",
        "ja": "ログインは未接続です（Google / Telegram は準備中）。ニックネームで送信され、審査後に表示されます。",
        "ar": "تسجيل الدخول غير متصل بعد (Google / Telegram قيد الإعداد). تُرسل المراجعات باسم مستعار وتظهر بعد المراجعة.",
        "th": "การเข้าสู่ระบบยังไม่เชื่อมต่อ (Google / Telegram อยู่ระหว่างตั้งค่า) รีวิวจะส่งด้วยชื่อเล่นและแสดงหลังผ่านการตรวจสอบ",
        "es": "El inicio de sesión aún no está conectado (Google / Telegram pendientes). Las reseñas se envían con un apodo y se muestran tras la revisión.",
        "fr": "La connexion n'est pas encore activée (Google / Telegram en attente). Les avis sont envoyés avec un pseudonyme et affichés après modération.",
    },
    "reviews.helpful": {
        "zh-CN": "有用", "zh-TW": "有用", "en": "Helpful", "ko": "유용함",
        "ja": "役に立った", "ar": "مفيد", "th": "มีประโยชน์",
        "es": "Útil", "fr": "Utile",
    },
    "reviews.reply": {
        "zh-CN": "回复", "zh-TW": "回覆", "en": "Reply", "ko": "답글",
        "ja": "返信", "ar": "رد", "th": "ตอบกลับ", "es": "Responder",
        "fr": "Répondre",
    },
    "reviews.report": {
        "zh-CN": "举报", "zh-TW": "檢舉", "en": "Report", "ko": "신고",
        "ja": "通報", "ar": "إبلاغ", "th": "รายงาน", "es": "Denunciar",
        "fr": "Signaler",
    },
    "reviews.reportReason": {
        "zh-CN": "举报原因", "zh-TW": "檢舉原因", "en": "Reason for reporting",
        "ko": "신고 사유", "ja": "通報理由", "ar": "سبب الإبلاغ",
        "th": "เหตุผลในการรายงาน", "es": "Motivo de la denuncia",
        "fr": "Motif du signalement",
    },
    "reviews.reportOk": {
        "zh-CN": "已举报，等待审核。", "zh-TW": "已檢舉，等待審核。",
        "en": "Reported. Pending review.", "ko": "신고되었습니다. 검토 대기 중입니다.",
        "ja": "通報しました。審査待ちです。", "ar": "تم الإبلاغ، بانتظار المراجعة.",
        "th": "รายงานแล้ว รอการตรวจสอบ",
        "es": "Denunciado. Pendiente de revisión.",
        "fr": "Signalé. En attente de modération.",
    },
    "reviews.adminReply": {
        "zh-CN": "管理员回复", "zh-TW": "管理員回覆", "en": "Admin reply",
        "ko": "관리자 답글", "ja": "管理者の返信", "ar": "رد المشرف",
        "th": "คำตอบจากผู้ดูแล", "es": "Respuesta del administrador",
        "fr": "Réponse de l'administrateur",
    },
    "comments.title": {
        "zh-CN": "评论", "zh-TW": "留言", "en": "Comments", "ko": "댓글",
        "ja": "コメント", "ar": "التعليقات", "th": "ความคิดเห็น",
        "es": "Comentarios", "fr": "Commentaires",
    },
    "comments.noComments": {
        "zh-CN": "暂无评论", "zh-TW": "暫無留言", "en": "No comments yet",
        "ko": "아직 댓글이 없습니다", "ja": "まだコメントがありません",
        "ar": "لا توجد تعليقات بعد", "th": "ยังไม่มีความคิดเห็น",
        "es": "Aún no hay comentarios",
        "fr": "Aucun commentaire pour le moment",
    },
    "comments.writeTitle": {
        "zh-CN": "写评论", "zh-TW": "寫留言", "en": "Write a comment",
        "ko": "댓글 작성", "ja": "コメントを書く", "ar": "كتابة تعليق",
        "th": "เขียนความคิดเห็น", "es": "Escribir un comentario",
        "fr": "Écrire un commentaire",
    },
    "comments.yourComment": {
        "zh-CN": "你的评论", "zh-TW": "你的留言", "en": "Your comment",
        "ko": "댓글 내용", "ja": "コメント内容", "ar": "تعليقك",
        "th": "ความคิดเห็นของคุณ", "es": "Tu comentario",
        "fr": "Votre commentaire",
    },
    "comments.nickname": {
        "zh-CN": "昵称", "zh-TW": "暱稱", "en": "Nickname", "ko": "닉네임",
        "ja": "ニックネーム", "ar": "الاسم المستعار", "th": "ชื่อเล่น",
        "es": "Apodo", "fr": "Pseudonyme",
    },
    "comments.nicknamePh": {
        "zh-CN": "请输入昵称", "zh-TW": "請輸入暱稱",
        "en": "Enter a nickname", "ko": "닉네임을 입력하세요",
        "ja": "ニックネームを入力", "ar": "أدخل اسمًا مستعارًا",
        "th": "กรอกชื่อเล่น", "es": "Introduce un apodo",
        "fr": "Saisissez un pseudonyme",
    },
    "comments.submit": {
        "zh-CN": "提交评论", "zh-TW": "提交留言", "en": "Submit comment",
        "ko": "댓글 제출", "ja": "コメントを送信", "ar": "إرسال التعليق",
        "th": "ส่งความคิดเห็น", "es": "Enviar comentario",
        "fr": "Envoyer le commentaire",
    },
    "comments.submitOk": {
        "zh-CN": "提交成功，待审核通过后展示。",
        "zh-TW": "提交成功，待審核通過後展示。",
        "en": "Submitted. It will be shown after review.",
        "ko": "제출되었습니다. 검토 후 표시됩니다.",
        "ja": "送信しました。審査後に表示されます。",
        "ar": "تم الإرسال. سيظهر بعد المراجعة.",
        "th": "ส่งสำเร็จ จะแสดงหลังผ่านการตรวจสอบ",
        "es": "Enviado. Se mostrará tras la revisión.",
        "fr": "Envoyé. Il sera affiché après modération.",
    },
    "comments.loginNote": {
        "zh-CN": "登录尚未接入（Google / Telegram 待配置），评论以昵称提交，须经审核后展示。",
        "zh-TW": "登入尚未接入（Google / Telegram 待配置），留言以暱稱提交，須經審核後展示。",
        "en": "Sign-in is not connected yet (Google / Telegram pending). Comments are submitted with a nickname and shown after moderation.",
        "ko": "로그인이 아직 연결되지 않았습니다(Google / Telegram 준비 중). 닉네임으로 제출되며 검토 후 표시됩니다.",
        "ja": "ログインは未接続です（Google / Telegram は準備中）。ニックネームで送信され、審査後に表示されます。",
        "ar": "تسجيل الدخول غير متصل بعد (Google / Telegram قيد الإعداد). تُرسل التعليقات باسم مستعار وتظهر بعد المراجعة.",
        "th": "การเข้าสู่ระบบยังไม่เชื่อมต่อ (Google / Telegram อยู่ระหว่างตั้งค่า) ความคิดเห็นจะส่งด้วยชื่อเล่นและแสดงหลังผ่านการตรวจสอบ",
        "es": "El inicio de sesión aún no está conectado (Google / Telegram pendientes). Los comentarios se envían con un apodo y se muestran tras la revisión.",
        "fr": "La connexion n'est pas encore activée (Google / Telegram en attente). Les commentaires sont envoyés avec un pseudonyme et affichés après modération.",
    },
    "comments.helpful": {
        "zh-CN": "有用", "zh-TW": "有用", "en": "Helpful", "ko": "유용함",
        "ja": "役に立った", "ar": "مفيد", "th": "มีประโยชน์",
        "es": "Útil", "fr": "Utile",
    },
    "comments.reply": {
        "zh-CN": "回复", "zh-TW": "回覆", "en": "Reply", "ko": "답글",
        "ja": "返信", "ar": "رد", "th": "ตอบกลับ", "es": "Responder",
        "fr": "Répondre",
    },
    "comments.report": {
        "zh-CN": "举报", "zh-TW": "檢舉", "en": "Report", "ko": "신고",
        "ja": "通報", "ar": "إبلاغ", "th": "รายงาน", "es": "Denunciar",
        "fr": "Signaler",
    },
    "comments.reportReason": {
        "zh-CN": "举报原因", "zh-TW": "檢舉原因",
        "en": "Reason for reporting", "ko": "신고 사유",
        "ja": "通報理由", "ar": "سبب الإبلاغ",
        "th": "เหตุผลในการรายงาน", "es": "Motivo de la denuncia",
        "fr": "Motif du signalement",
    },
    "comments.reportOk": {
        "zh-CN": "已举报，等待审核。", "zh-TW": "已檢舉，等待審核。",
        "en": "Reported. Pending review.",
        "ko": "신고되었습니다. 검토 대기 중입니다.",
        "ja": "通報しました。審査待ちです。",
        "ar": "تم الإبلاغ، بانتظار المراجعة.",
        "th": "รายงานแล้ว รอการตรวจสอบ",
        "es": "Denunciado. Pendiente de revisión.",
        "fr": "Signalé. En attente de modération.",
    },
    "comments.adminReply": {
        "zh-CN": "管理员回复", "zh-TW": "管理員回覆", "en": "Admin reply",
        "ko": "관리자 답글", "ja": "管理者の返信", "ar": "رد المشرف",
        "th": "คำตอบจากผู้ดูแล", "es": "Respuesta del administrador",
        "fr": "Réponse de l'administrateur",
    },
}


def set_key(data, dotted, value):
    section, key = dotted.split(".", 1)
    data.setdefault(section, {})[key] = value


def main():
    for loc in LOCALES:
        path = os.path.join(ROOT, "locales", f"{loc}.json")
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        added = 0
        for dotted, by_loc in {**FILL, **NEW}.items():
            if loc not in by_loc:
                continue
            section, key = dotted.split(".", 1)
            if key in data.get(section, {}):
                continue
            set_key(data, dotted, by_loc[loc])
            added += 1
        with open(path, "w", encoding="utf-8") as f:
            # 保持仓库原有风格：单行紧凑 JSON、无结尾换行。
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print(f"{loc}: +{added} keys")


if __name__ == "__main__":
    main()
