/**
 * Multi-Region & Localization ASO Engine (ASO Audit Point 2)
 * Generates localized ASO metadata recommendations for 5 key global target markets.
 */

export function generateLocalizationAudit(scrapedData) {
  const currentTitle = scrapedData.title || '';
  const currentSummary = scrapedData.summary || '';
  const genre = scrapedData.genre || 'Game';

  const cleanBrand = currentTitle.split(/[:\-\|]/)[0].trim();

  const regions = [
    {
      code: 'US',
      country: 'United States',
      flag: '🇺🇸',
      language: 'English (en-US)',
      titleStrategy: `${cleanBrand}: ${genre} Master`,
      shortDescStrategy: `⚡ Conque 1,000+ ${genre.toLowerCase()} levels! Play 100% offline & win rewards.`,
      keywords: ['free game', 'offline play', 'puzzle 3d', 'fun levels', 'casual game'],
      conversionTips: 'US users respond best to action verbs, social proof ("Join 1M+ players"), and clear offline callouts.'
    },
    {
      code: 'JP',
      country: 'Japan',
      flag: '🇯🇵',
      language: 'Japanese (ja-JP)',
      titleStrategy: `${cleanBrand}【無料パズルゲーム】`,
      shortDescStrategy: `爽快${genre}パズル！1000以上のステージを体験。オフラインでプレイ可能！`,
      keywords: ['パズル', '無料ゲーム', 'オフライン', '人気', '脳トレ', '爽快'],
      conversionTips: 'Japanese listings convert significantly higher with Katakana/Kanji hooks, character artwork, and "無課金/オフライン" (Free/Offline) badges.'
    },
    {
      code: 'KR',
      country: 'South Korea',
      flag: '🇰🇷',
      language: 'Korean (ko-KR)',
      titleStrategy: `${cleanBrand} - ${genre} 퍼즐 3D`,
      shortDescStrategy: `🔥 1000개 이상의 다양한 스테이지 도전! 무료 오프라인 플레이 가능.`,
      keywords: ['퍼즐게임', '무료게임', '오프라인게임', '인기게임', '두뇌회전'],
      conversionTips: 'Korean users favor high-vibrancy visuals, rank/competition badges, and fast-paced gameplay descriptions.'
    },
    {
      code: 'DE',
      country: 'Germany',
      flag: '🇩🇪',
      language: 'German (de-DE)',
      titleStrategy: `${cleanBrand}: ${genre} Spiel 3D`,
      shortDescStrategy: `⚡ Meistere 1.000+ Level! Spiele 100% offline & ohne Werbung. Jetzt laden!`,
      keywords: ['denkspiel', 'kostenlos', 'ohne internet', '3d puzzle', 'spaß'],
      conversionTips: 'German users prioritize data privacy, no-forced-ads guarantees ("ohne Werbung"), and performance stability.'
    },
    {
      code: 'BR',
      country: 'Brazil / LatAm',
      flag: '🇧🇷',
      language: 'Portuguese (pt-BR)',
      titleStrategy: `${cleanBrand}: Jogo de ${genre}`,
      shortDescStrategy: `🔥 Desafie mais de 1.000 níveis incríveis! Jogue offline sem internet.`,
      keywords: ['jogo gratis', 'sem internet', 'quebra cabeça', 'passatempo', 'desafio'],
      conversionTips: 'Latin American markets show high conversion for offline capability ("sem internet"), low install file size, and family-friendly badges.'
    }
  ];

  return {
    regions,
    readinessScore: 40, // Base unlocalized app score
    recommendation: 'Target app is currently published in English only. Localizing title & short description for Japan (ja-JP) and South Korea (ko-KR) can unlock +25% to +40% additional organic downloads.'
  };
}
