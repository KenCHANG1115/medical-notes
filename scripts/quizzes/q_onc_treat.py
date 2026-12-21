import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('onc-cancer-treatment')
fc = B.fc
fc(1, ['錯。', '錯。', '**正確**。', '錯。'], '考點：化療單獨可能治癒的晚期癌。')
fc(2, ['錯。KPS 100。', '錯。', '**正確**。', '錯。'], '考點：KPS < 70 或 ECOG ≥ 3 預後差。')
fc(3, ['**最不恰當（本題答案）**。anthracycline → 心臟毒性。', '恰當。', '恰當。可逆心臟功能下降。', '恰當。'], '考點：晚期副作用。')
fc(4, ['**最不恰當（本題答案）**。拓樸異構酶 II 抑制劑 → AML。', '恰當。', '恰當。', '恰當。'], '考點：續發癌。')
fc(5, ['錯。出血性膀胱炎。', '錯。心臟。', '錯。', '**正確**。神經病變、便秘、腸阻塞。'], '考點：招牌副作用。')
fc(6, ['會。', '會。', '**最不會（本題答案）**。', '會。'], '考點：-nib 激酶抑制劑。')
fc(8, ['錯。5-FU、capecitabine。', '**正確**。', '錯。', '錯。'], '考點：mitomycin 也是延遲性骨髓抑制。')
fc(9, ['是。', '是。', '是。', '**不是（本題答案）**。'], '考點：doxorubicin → 心。')
fc(10, ['會用。cetuximab。', '會用。EGFR TKI。', '**不被應用（本題答案）**。', '會用。trastuzumab。'], '考點：肉瘤不用 EGFR／HER2 標靶。',
   options=['結腸癌', '肺癌', '腸平滑肌惡性肉瘤（intestinal leiomyosarcoma）', '乳癌'])
fc(11, ['**正確**。也抑制 c-KIT。', '錯。', '錯。', '錯。'], '考點：imatinib → CML、Ph+ ALL、GIST。')
fc(12, ['正確。', '正確。', '**錯誤（本題答案）**。MGMT 表現 → DNA 損傷被修復 → 療效差。', '正確。'], '考點：glioblastoma。')

S = B.single
S('n01', 2, '（改寫自 FC 105 年）Cisplatin 最經典的電解質副作用？', ['低血鎂', '高血鈣', '高血鈉', '高血氯', '高血鎂'], 0,
  ['**正確**。腎小管鎂流失。', '錯。', '錯。', '錯。', '錯。'], '考點：cisplatin → 腎、低鎂、耳、嘔吐。')
S('n02', 4, '（改寫自 FC 111 年）腫瘤逃避免疫的機轉，何者錯誤？', ['腫瘤分泌 interferon-γ 抑制免疫', '表現 PD-L1 結合 T 細胞 PD-1', 'MHC I 喪失', '吸引調節性 T 細胞', '經 B7–CTLA-4 抑制 T 細胞'], 0,
  ['**錯誤（本題答案）**。', '正確。', '正確。', '正確。', '正確。CTLA-4 在 T 細胞上。'], '考點：檢查點抑制劑解除煞車。')
S('i01', 3, '依下圖，BRAF V600E 黑色素瘤用的 vemurafenib 作用在哪條路徑？', ['RAS → RAF → MEK → MAP', 'PI3K → AKT → mTOR', '細胞核荷爾蒙受體', 'CDK 與細胞分裂', '血管新生'], 0,
  ['**正確**。', '錯。-limus 是 mTOR 抑制劑。', '錯。', '錯。', '錯。bevacizumab。'], '考點：靶點 → 癌別。', img='h78-3.png')
S('n03', 2, 'Cyclophosphamide 或 ifosfamide 引起出血性膀胱炎，預防用？', ['Mesna', 'Leucovorin', 'Dexrazoxane', 'Hyaluronidase', 'Allopurinol'], 0,
  ['**正確**。', '錯。MTX 救援。', '錯。anthracycline 外滲。', '錯。vinca 外滲。', '錯。'], '考點：解毒劑配對。')
S('n04', 2, 'Doxorubicin 外滲。處置？', ['冰敷＋dexrazoxane', '熱敷＋hyaluronidase', '只抬高', '熱敷', '立即手術'], 0,
  ['**正確**。', '錯。vinca。', '錯。', '錯。', '錯。'], '考點：發泡劑外滲。')
S('n05', 3, 'Cetuximab 用於大腸癌前一定要確認？', ['KRAS 沒有突變', 'HER2 陽性', 'EGFR exon 19 缺失', 'BRAF V600E', 'MSI-H'], 0,
  ['**正確**。KRAS 突變無效。', '錯。', '錯。肺癌 TKI。', '錯。', '錯。'], '考點：EGFR 抗體 → 大腸、頭頸。')
S('n06', 4, 'Ipilimumab 治療後頭痛、疲倦，多種腦下垂體激素低下。最可能？', ['腦下垂體炎（免疫相關）', '腦轉移', 'SIADH', '敗血症', '輸注反應'], 0,
  ['**正確**。CTLA-4 多、常永久。', '錯。', '錯。', '錯。', '錯。'], '考點：免疫相關副作用 → 類固醇。')

F = B.flash
F('f01', 1, '化療可治癒的晚期癌？', '白血病、何杰金、部分淋巴瘤、**生殖細胞瘤**、妊娠滋養層、兒童腫瘤、小細胞肺癌、卵巢癌。')
F('f02', 2, '化療招牌副作用？', '**cisplatin 腎低鎂耳**；**doxorubicin 心**；**bleomycin 肺**；**vincristine 神經便秘**；**cyclophosphamide 膀胱炎（mesna）**；**mitomycin HUS**；5-FU 手足；irinotecan 腹瀉。')
F('f03', 3, '標靶配對？', '**EGFR**：cetuximab（大腸、頭頸，KRAS 突變無效）、TKI（肺）；**HER2**：trastuzumab（乳、胃）；**imatinib**：BCR-ABL、c-KIT；**VEGF**：bevacizumab。')
F('f04', 4, '檢查點抑制劑副作用？', '皮膚最常見、腸炎、肝炎、甲狀腺低下、**腦下垂體炎（CTLA-4）**、肺炎、**心肌炎** → 類固醇；CAR-T → **CRS**。')
B.save(allow_skip=(7, 13))
