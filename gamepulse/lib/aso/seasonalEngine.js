/**
 * Seasonal & LiveOps Event ASO Engine (ASO Audit Point 7)
 * Generates event-focused metadata & visual experiment packs for upcoming holidays & seasonal campaigns.
 */

export function generateSeasonalAsoEngine(scrapedData) {
  const currentTitle = scrapedData.title || '';
  const cleanBrand = currentTitle.split(/[:\-\|]/)[0].trim();
  const genre = scrapedData.genre || 'Game';

  const seasonalEvents = [
    {
      id: 'halloween',
      name: '🎃 Halloween Spooktacular Update',
      season: 'October / Q4',
      status: 'UPCOMING SEASON',
      titleVariant: `${cleanBrand}: Haunted ${genre}`,
      shortDescVariant: `🎃 Spooky Halloween Event! Unlock exclusive haunted skins, 50 new levels & daily treats!`,
      iconOverlayDirective: `Add a jack-o'-lantern / spiderweb badge in top-right corner of icon. Use purple/orange contrast lighting.`,
      screenshotDirective: `Incorporate spooky background lighting, bat particle effects, and top banner caption "HALLOWEEN SPECIAL EVENT!"`,
      expectedLift: '+14% to +22% CBR lift during October'
    },
    {
      id: 'holidays',
      name: '🎄 Winter Holiday & Christmas Festival',
      season: 'December / Q4',
      status: 'PEAK ORGANIC TRAFFIC',
      titleVariant: `${cleanBrand}: Holiday ${genre}`,
      shortDescVariant: `🎄 Winter Festival Update! Collect Santa gifts, play snowy levels & claim holiday rewards!`,
      iconOverlayDirective: `Overlay Santa hat badge or snow particle frame around app icon logo.`,
      screenshotDirective: `Add festive snow particles, red/gold gift boxes, and top banner caption "HAPPY HOLIDAYS & WINTER EVENT!"`,
      expectedLift: '+18% to +28% CBR lift during Dec–Jan'
    },
    {
      id: 'anniversary',
      name: '🎉 Anniversary & Major LiveOps Party',
      season: 'Year-Round LiveOps',
      status: 'HIGH CONVERSION HOOK',
      titleVariant: `${cleanBrand}: 1st Anniversary`,
      shortDescVariant: `🎉 1-Year Anniversary LiveOps! Log in for 7 days to get FREE VIP rewards & mega boosters!`,
      iconOverlayDirective: `Add golden "1st ANNIVERSARY" or "VIP" ribbon badge across bottom of icon.`,
      screenshotDirective: `Display celebration confetti, golden gift chests, and top caption banner "CELEBRATE 1st ANNIVERSARY WITH US!"`,
      expectedLift: '+12% to +19% CBR lift during event week'
    }
  ];

  return {
    seasonalEvents,
    activeSeasonRecommendation: `Q4 Holiday & Halloween events drive the highest organic store traffic of the year. Preparing seasonal metadata and graphic badges 2 weeks prior to event launch yields an average +20% conversion rate spike.`
  };
}
