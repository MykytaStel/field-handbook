/* v2.4 4-Level SRS Scheduler & Category Mastery Analytics */
const SrsEngine = (() => {
  // Quality: 1=Again, 2=Hard, 3=Good, 4=Easy
  function review(srsMap, cardId, quality) {
    const cur = srsMap[cardId] || { reps: 0, intervalDays: 0, ease: 2.5, lapses: 0 };
    let reps = cur.reps;
    let intervalDays = cur.intervalDays;
    let ease = cur.ease;
    let lapses = cur.lapses;

    if (quality === 1) {
      reps = 0;
      intervalDays = 0;
      lapses += 1;
      ease = Math.max(1.3, ease - 0.2);
    } else {
      reps += 1;
      if (reps === 1) intervalDays = quality === 4 ? 3 : 1;
      else if (reps === 2) intervalDays = quality === 4 ? 6 : 3;
      else intervalDays = Math.round(intervalDays * ease * (quality === 4 ? 1.25 : quality === 2 ? 0.8 : 1.0));
      ease = Math.max(1.3, Math.min(3.0, ease + (quality - 3) * 0.1));
    }

    return {
      reps,
      intervalDays,
      ease: Number(ease.toFixed(2)),
      lapses,
      dueAt: Date.now() + intervalDays * 86400000
    };
  }

  function categoryStats(cards, masteredIds, srsMap) {
    const map = {};
    for (const c of cards) {
      if (!map[c.category]) map[c.category] = { category: c.category, total: 0, mastered: 0, lapses: 0 };
      map[c.category].total += 1;
      if (masteredIds.includes(c.id)) map[c.category].mastered += 1;
      if (srsMap[c.id]?.lapses) map[c.category].lapses += srsMap[c.id].lapses;
    }
    return Object.values(map).sort((a, b) => (a.mastered / a.total) - (b.mastered / b.total));
  }

  return { review, categoryStats };
})();
