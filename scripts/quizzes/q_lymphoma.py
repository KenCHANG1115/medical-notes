import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('lymphoma-cll')
fc = B.fc
fc(1, ['錯。', '**正確**。切除最大的一顆淋巴結。', '錯。細針抽吸不應當第一步。', '錯。'], '考點：淋巴瘤 = 大、橡皮狀、不痛。',
   options=['淋巴結超音波', '切除性生檢（excisional biopsy）', '細針穿刺（fine needle aspiration）', '正子掃描（PET scan）'])
fc(2, ['**正確**。成熟 B 細胞來源。', '錯。', '錯。HIV 相關幾乎全部 EBV 陽性。', '錯。非 HIV 者約 1/3。'], '考點：RS 細胞 CD30、CD15 陽性。',
   options=['目前認為其淋巴癌細胞最可能是源自於 B 細胞', '目前認為其淋巴癌細胞最可能是源自於 T 細胞淋巴球', 'HIV 感染相關之何杰金氏淋巴癌細胞裡幾乎都看不到 EBV 感染的證據', '非 HIV 感染相關之何杰金氏淋巴癌細胞裡幾乎都看得到 EBV 感染的證據'])
fc(3, ['錯。', '**正確**。橫膈兩側。', '錯。', '錯。IV 期。'], '考點：分期。')
fc(4, ['錯。實體癌常見。', '錯。', '**正確**。', '錯。'], '考點：何杰金的旁腫瘤。')
fc(5, ['**正確**。', '錯。', '錯。', '錯。'], '考點：rituximab 是抗 CD20。',
   options=['diffuse large B cell lymphoma', 'peripheral T cell lymphoma', 'multiple myeloma', 'acute lymphoblastic leukemia'])
fc(6, ['錯。', '**正確**。青少年男性＋縱膈腫塊。', '錯。', '錯。'], '考點：高度侵襲淋巴瘤。', img='fc-t-lbl-cxr',
   stem='一位 18 歲男性因頸部淋巴結腫大應診，抽血檢查發現血紅素為 12.5 gm/dL，白血球 3,550/µL，其中 blast 2%，血小板 135,000/µL。胸部 X 光如下圖。此病人最可能的診斷為何？',
   options=['precursor B cell lymphoblastic lymphoma/leukemia', 'precursor T cell lymphoblastic lymphoma/leukemia', "Burkitt's lymphoma", 'adult T cell lymphoma/leukemia'])
fc(7, ['**正確**。', '錯。R-CHOP 可治癒。', '錯。對免疫化療敏感。', '錯。II 期標準是全身免疫化療。'], '考點：DLBCL。',
   options=['一般而言，積極化學治療約可達到 70% 的緩解率（remission rate）', '除非進行造血幹細胞移植，否則無治癒可能', '屬於 aggressive malignancy，腫瘤生長速度快，化學藥物治療效果不佳', '應該儘可能只給予 radiation therapy 就好，避免給予 systemic chemotherapy，以免以後發生 secondary leukemia'])
fc(8, ['正確。', '正確。', '正確。中樞神經預防。', '**錯誤（本題答案）**。成人 5 年存活約 60–80%。'], '考點：Burkitt 倍增時間 < 24 小時。', img='fc-burkitt-marrow',
   stem='一位 46 歲男性，過去無特殊病史，因呼吸急促、腹部腫脹而被送到急診。理學檢查呈現結膜蒼白，脾臟腫大並且有腹水。白血球 8,450/µL，分類 blast 2.9%、myelocyte 1%、metamyelocyte 3.8%、band 6.7%、segmented neutrophil 37.1%、lymphocyte 31.4%；血紅素 9.7 g/dL，血小板 55,000/µL，尿酸 12.1 mg/dL，LDH 2,342 U/L。骨髓細胞如下圖，染色體有 t(2;8)(p12;q24) 之變化。以下關於最可能疾病之診斷與治療，何者錯誤？')
fc(9, ['錯。', '錯。心臟。', '**正確**。神經病變。', '錯。'], '考點：bleomycin → 肺。')
fc(10, ['錯。', '錯。', '錯。', '**正確**。JC 病毒再活化。'], '考點：rituximab 也會 B 肝再活化。')
fc(11, ['**正確**。', '錯。', '錯。', '錯。最差。'], '考點：CLL 預後。', sec=4)
fc(12, ['正確。', '**錯誤（本題答案）**。有貧血預後較差。', '正確。', '正確。'], '考點：CLL 特徵。', sec=4,
   options=['病人周邊血中 clonal B cells 5,000/µL 以上，是診斷 CLL 的重要依據', '初步診斷時有貧血的病人，比沒有貧血的病人預後較佳', '其周邊血液抹片常可看到泥細胞（smudge cell）', '丙型球蛋白（gamma globulin）的降低是常見表現之一'])
fc(13, ['正確。', '**錯誤（本題答案）**。無症狀早期觀察；治療用 BTK 抑制劑或 venetoclax。', '正確。', '正確。'], '考點：CD5＋CD23 陽性。', sec=4, img='fc-cll-smear',
   stem='一位 65 歲男性，白血球高達 160,000/µL、血紅素 12.7 g/dL、血小板 165,000/µL，分類 segmented neutrophil 14%、lymphocyte 80.3%，細胞如下圖。這些淋巴球表達 CD19、CD5、dim CD20、CD23、dim kappa light chain restriction，而 CD10 與 CD34 均陰性。以下何者錯誤？')
fc(14, ['**錯誤（本題答案）**。是成熟 B 淋巴球，不是芽細胞。', '正確。', '正確。', '正確。'], '考點：≥ 5 × 10⁹/L 持續 ≥ 3 個月。', sec=4)

S = B.single
S('n01', 4, '周邊血單株 B 淋巴球，CD5 陽性但 CD23 陰性、cyclin D1 陽性。最可能？', ['被套細胞淋巴瘤', 'CLL', '濾泡型淋巴瘤', '毛細胞白血病', 'Burkitt'], 0,
  ['**正確**。', '錯。CD23 陽性。', '錯。', '錯。', '錯。'], '考點：CLL 與被套細胞的區分。')
S('n02', 4, 'CLL 病人淋巴結突然快速長大、LDH 上升、B 症狀。要想到？', ['Richter 轉化成 DLBCL', '自體免疫溶血', '低丙型球蛋白', '感染', 'MBL'], 0,
  ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '考點：CLL 併發症。')
S('n03', 1, '新診斷 NHL 預計使用 rituximab，治療前必驗？', ['HBV、HCV、HIV', 'G6PD', 'ANA', 'EBV', 'Coombs'], 0,
  ['**正確**。B 肝再活化。', '錯。', '錯。', '錯。', '錯。'], '考點：rituximab 副作用。')
S('n04', 2, '何杰金淋巴瘤的標準化療？', ['ABVD', 'R-CHOP', '7+3', 'VRd', 'ATRA＋arsenic'], 0,
  ['**正確**。治癒率 > 85%。', '錯。DLBCL。', '錯。AML。', '錯。骨髓瘤。', '錯。APL。'], '考點：何杰金治療。')
S('n05', 3, '無症狀的濾泡型淋巴瘤 IV 期，處置？', ['可先觀察', '立即高劑量化療', '異體移植', '一定要放療全身', 'ATRA'], 0,
  ['**正確**。惰性淋巴瘤難以根治。', '錯。', '錯。', '錯。', '錯。'], '考點：惰性 vs 侵襲性。')

B.case('c01', 1, '題組：頸部淋巴結', '62 歲男性長期抽菸，右頸部單顆 2.5 cm 硬、固定、不痛的淋巴結 4 週。',
  [STEP('第一步？', ['耳鼻喉檢查找頭頸部原發癌', '直接 PET', '細針抽吸確診', '抗生素觀察 2 週', '切除淋巴結'], 0,
        ['**正確**。', '錯。', '錯。', '錯。', '錯。沒找到原發才切。'], '抽菸者頸部硬淋巴結。'),
   STEP('耳鼻喉沒找到病灶，下一步？', ['切除最大的一顆淋巴結', '細針抽吸', '觀察', '放療', '化療'], 0,
        ['**正確**。', '錯。組織太少。', '錯。', '錯。', '錯。'], '切除性生檢。'),
   STEP('若是左鎖骨上淋巴結，要想到？', ['腸胃道癌（Virchow）', '何杰金', '感染', '甲狀腺癌', '一定良性'], 0,
        ['**正確**。鎖骨上一定異常。', '錯。', '錯。', '錯。', '錯。'], '鎖骨上淋巴結。')])

F = B.flash
F('f01', 1, '要處理的淋巴結？', '**> 2 cm、鎖骨上、> 40 歲、硬、不痛、持續**；淋巴瘤：橡皮狀可動；轉移：硬固定；**切除性生檢**，不用 FNA。')
F('f02', 2, '何杰金？', 'B 細胞、雙峰；**RS 細胞 CD30、CD15**；HIV 相關幾乎全 EBV；喝酒後淋巴結痛；**微小變化腎病**；**ABVD**。')
F('f03', 3, 'NHL？', '**DLBCL 最常見 → R-CHOP**；惰性可觀察；**Burkitt t(8;14)／t(2;8) MYC** → 立即治療＋中樞預防；vincristine 神經病變；rituximab → B 肝、PML。')
F('f04', 4, 'CLL？', '成熟 B ≥ 5000 × 3 月；**CD5＋CD23＋**；smudge cell；低丙球、AIHA、Richter；**del(13q) 好、del(17p) 差**；BTK 抑制劑。')
B.save()
