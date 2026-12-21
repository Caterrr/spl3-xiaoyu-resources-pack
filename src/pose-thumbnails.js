// Each 6 × 4 sheet stores full-body portraits in this fixed order.
const sheets = [
  {url: new URL('./assets/pose-icons/poses-73a48e8448a8.webp', import.meta.url).href, ids: [
    "rest", "stand", "crouch", "Emote_WaveHands_EdWait",
    "Emote_BlowKiss_EdWait", "Emote_SittingCrossedLegs_EdWait", "Wait_Plaza_LeanWall00", "win15",
    "amiibo_Relax", "amiibo_Talk", "amiibo_WaitFreeze", "amiibo_Disappear",
    "warm", "amiibo_Stretch", "amiibo_Greeting", "amiibo_Pose_NwBtl00_EdWait",
    "amiiboPose_Standing_Vss", "amiiboPose_Standing_TalkA", "amiiboPose_Standing_IkaPose", "amiiboPose_Sitting_Vss",
    "amiiboPose_Sitting_TalkA", "Emote_TransformationPose00_EdWait", "Emote_BigJump00_EdWait", "Emote_Yancha_EdWait"
  ]},
  {url: new URL('./assets/pose-icons/poses-d2b049edc94c.webp', import.meta.url).href, ids: [
    "Emote_Shivering00_EdWait", "Emote_Idol00_EdWait", "Emote_Idol01_EdWait", "Emote_Idol02_EdWait",
    "Emote_IkachanDance_EdWait", "Emote_Win_Blst01_EdWait", "Emote_Win_Brsh01_EdWait", "Emote_Win_Sber01_EdWait",
    "Emote_Win_Rllr01_EdWait", "Emote_Win_Strn01_EdWait", "Emote_Win_Slsh01_EdWait", "Emote_Win_Shlt01_EdWait",
    "Emote_Win_Shtr01_EdWait", "Emote_Win_Mnvr01_EdWait", "Emote_Win_Chrg01_EdWait", "Emote_Win_Spnr01_EdWait",
    "Emote_Win_SpnrQuickT01_EdWait", "Emote_Win_SpnrHyperShort01_EdWait", "Emote_Win_SlshDouble02_EdWait", "Emote_Win_SpnrStandardT01_EdWait",
    "Emote_Win_SpnrHyperT01_EdWait", "Emote_Win_SpnrDownpour01_EdWait", "Emote_Win_SlshBathtub02_EdWait", "Emote_Win_SpnrSerein01_EdWait"
  ]},
  {url: new URL('./assets/pose-icons/poses-27b5db2d9435.webp', import.meta.url).href, ids: [
    "win13", "Emote_Win_Tricol", "Emote_Win04_EdWait", "Emote_Win07_EdWait",
    "Emote_Win08_EdWait", "Emote_Win09_EdWait", "Emote_Win10_EdWait", "Emote_Win11_EdWait",
    "Emote_Win12_EdWait", "Emote_Win14_EdWait", "Emote_Win16_EdWait", "Emote_Win17_EdWait",
    "Emote_Win18_EdWait", "Emote_Win19_EdWait", "Emote_Win20_EdWait", "Emote_Win21_EdWait",
    "Emote_Win22_EdWait", "Emote_Win23_EdWait", "Emote_Win24_EdWait", "Emote_Win25_EdWait",
    "Emote_Win26_EdWait", "Emote_Win27_EdWait", "Emote_Win28_EdWait", "Emote_Win29_EdWait"
  ]},
  {url: new URL('./assets/pose-icons/poses-617b25dfd609.webp', import.meta.url).href, ids: [
    "Emote_Win30_EdWait", "Emote_Win31_EdWait", "Emote_Win32_EdWait", "Emote_Win33_EdWait",
    "Emote_Win34_EdWait", "Emote_Win35_EdWait", "Emote_Win36_EdWait", "Emote_Win37_EdWait",
    "Emote_Win38_EdWait", "Emote_Win39_EdWait", "Emote_Win_Pair00R_EdWait", "Emote_Win_Pair00L_EdWait",
    "Emote_Win_X00A_EdWait", "Emote_Win_X00B_EdWait", "Emote_Win_X00C_EdWait", "Emote_Win_X00D_EdWait",
    "Wait_Plaza_SurpriseB", "Wait_Plaza_TalkOnPhone", "Wait_Plaza_Yawn", "Wait_Plaza_RhythmA",
    "Wait_Plaza_PlayingCard00", "Wait_Plaza_Insert", "Wait_Plaza_WipingAwayDust", "Demo_Waiting_Train"
  ]},
  {url: new URL('./assets/pose-icons/poses-f2e36f8e0207.webp', import.meta.url).href, ids: [
    "Wait_Plaza_SquareGirl", "Wait_Plaza_LookAround", "Wait_Plaza_TeenageHooligan", "Wait_Plaza_LookShopA",
    "Wait_Plaza_LookingAtPhone", "Wait_Plaza_Wall", "Wait_Plaza_ScratchFace", "Wait_Plaza_ScratchHead",
    "Wait_Plaza_TakingPhoto", "Wait_Plaza_HarleyQuinn", "Wait_Plaza_DanceHigh", "Wait_Plaza_LookImportant",
    "Wait_Plaza_Badguy", "Wait_Plaza_Pondering", "Wait_Plaza_Dance", "Wait_Plaza_Brave",
    "Wait_Plaza_Pitching", "Wait_Plaza_PhoneGameA", "Wait_Plaza_SittingGroupTalk00A", "Wait_Plaza_SittingGround00",
    "Wait_Plaza_SittingDangling00", "Wait_Plaza_IdolFan_A", "Wait_Plaza_CraneGame", "Wait_Plaza_TablePhone"
  ]},
  {url: new URL('./assets/pose-icons/poses-525df8e62463.webp', import.meta.url).href, ids: [
    "Wait_Plaza_TableBook", "Wait_Plaza_RunwayModel", "Wait_Plaza_SittingStairs00", "Wait_Plaza_SittingStairsCorner00",
    "Wait_Plaza_Chair", "Wait_Plaza_TalkChairA", "Demo_Sitting_Train", "Wait_Plaza_Fes_Mosh_A",
    "Wait_Plaza_Fes_Drink_A", "Wait_Plaza_Fes_WaveATowel", "Wait_Plaza_Fes_Flag", "FesAction_A_SAND",
    "Wait_Fes_RidingMikoshi00A", "Wait_Plaza_Fes_UpHand_R", "Wait_Plaza_Fes_CheckChoreography00", "Wait_Plaza_Fes_VideoShooting00",
    "Wait_Plaza_Fes_DanceVideoShooting00A", "Wait_Plaza_Fes_HeadJelly", "Wait_Plaza_Fes_Selfy", "Wait_Shop",
    "Demo_Wait_Making00", "Wait_Making00", "Wait_Making01", "Wait_Making02"
  ]},
  {url: new URL('./assets/pose-icons/poses-03fbd1050dbd.webp', import.meta.url).href, ids: [
    "Wait_Making03", "Wait_Making04", "Shop_Change", "AW_BrandPoseCollectionA@0",
    "AW_BrandPoseCollectionC@0", "AW_BrandPoseCollectionD@0", "AW_MissionPlayer@0", "AW_PoseCollectionA@0",
    "TestPose_Wait", "Test_amiiboPose00", "Tstance"
  ]},
  {url: new URL('./assets/pose-icons/poses-0a0c62d85eaa.webp', import.meta.url).href, ids: [
    "Emote_Win_Blst02_EdWait", "Emote_Win_Brsh02_EdWait", "Emote_Win_Sber02_EdWait", "Emote_Win_Rllr02_EdWait",
    "Emote_Win_Strn02_EdWait", "Emote_Win_Slsh02_EdWait", "Emote_Win_Shlt02_EdWait", "Emote_Win_Shtr02_EdWait",
    "Emote_Win_Mnvr02_EdWait", "Emote_Win_Chrg02_EdWait", "Emote_Win_Spnr02_EdWait", "Emote_Win_Blst03_EdWait",
    "Emote_Win_Brsh03_EdWait", "Emote_Win_Sber03_EdWait", "Emote_Win_Rllr03_EdWait", "Emote_Win_Strn03_EdWait",
    "Emote_Win_Slsh03_EdWait", "Emote_Win_Shlt03_EdWait", "Emote_Win_Shtr03_EdWait", "Emote_Win_Mnvr03_EdWait",
    "Emote_Win_Chrg03_EdWait", "Emote_Win_Spnr03_EdWait"
  ]},
  {url: new URL('./assets/pose-icons/poses-dd56d8a37bea.webp', import.meta.url).href, ids: [
    "ToHumanStandby_Shtr00", "ToHumanStandby_Blst00", "ToHumanStandby_Mnvr00", "ToHumanStandby_Spnr00",
    "ToHumanStandby_Chrg00", "ToHumanStandby_Rllr00", "ToHumanStandby_Brsh00", "ToHumanStandby_Slsh00",
    "ToHumanStandby_Shlt00", "ToHumanStandby_Strn00", "ToHumanStandby_Sber00", "Shop_Wait_Shtr",
    "Shop_Wait_Blst", "Shop_Wait_Mnvr", "Shop_Wait_Spnr", "Shop_Wait_Chrg",
    "Shop_Wait_Rllr", "Shop_Wait_Brsh", "Shop_Wait_Slsh", "Shop_Wait_Shlt",
    "Shop_Wait_Strn", "Shop_Wait_Sber"
  ]},
];

const tiles = new Map();
for (const {url, ids} of sheets) {
  ids.forEach((id, index) => tiles.set(id, {url, x: (index % 6) * 20, y: Math.floor(index / 6) * 100 / 3}));
}

export function poseThumbnail(id) {
  const tile = tiles.get(id);
  if (!tile) return null;
  const art = document.createElement('span');
  art.className = 'pose-art';
  art.setAttribute('aria-hidden', 'true');
  art.style.backgroundImage = 'url("' + tile.url + '")';
  art.style.backgroundPosition = tile.x + '% ' + tile.y + '%';
  return art;
}
