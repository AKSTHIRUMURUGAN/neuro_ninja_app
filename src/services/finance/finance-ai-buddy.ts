import {
  detectRecurringBills,
  getAccounts,
  getBurnRateSummary,
  getDailyLimitStatus,
  getEMISafety,
  getEmisV2,
  getFinancialHealthScore,
  getGoalsV2,
  getNetWorthSummaryV2,
  getProfileV2,
  getSpendingByGroup,
} from './finance-service';

export type BuddyLanguage = 'en' | 'ta';

export async function generateDailyMoneyBriefing(lang: BuddyLanguage = 'en'): Promise<string> {
  const [daily, burn, bills, health, profile] = await Promise.all([
    getDailyLimitStatus(),
    getBurnRateSummary('30d'),
    detectRecurringBills(),
    getFinancialHealthScore(),
    getProfileV2(),
  ]);
  const c = profile.currency || '₹';

  if (lang === 'ta') {
    return (
      `வணக்கம்! இன்று உங்கள் செலவு ${c}${daily.todaySpent.toLocaleString()} / ${c}${daily.dailyLimit.toLocaleString()}. ` +
      (daily.isOverLimit
        ? `இன்று வரம்பை விட ${c}${Math.abs(daily.remainingToday).toLocaleString()} அதிகமாக செலவாகியுள்ளது. `
        : `இன்று இன்னும் ${c}${daily.remainingToday.toLocaleString()} செலவு செய்யலாம். `) +
      `உங்கள் நிதி ஆரோக்கிய மதிப்பெண் ${health.score}/100 (${health.grade}). ` +
      `கடந்த 30 நாட்களில் செலவு ${c}${burn.totalSpent.toLocaleString()}, தொடர் பில்கள் ${bills.length} உள்ளன.`
    );
  }

  return (
    `Hey! Today you've spent ${c}${daily.todaySpent.toLocaleString()} out of your ${c}${daily.dailyLimit.toLocaleString()} daily allowance ` +
    `(${daily.isOverLimit ? `${c}${Math.abs(daily.remainingToday).toLocaleString()} over` : `${c}${daily.remainingToday.toLocaleString()} left`}, 🔥 ${daily.underLimitStreakDays}d streak).\n\n` +
    `• Financial Health Score: ${health.score}/100 (${health.grade})\n` +
    `• 30D Spend: ${c}${burn.totalSpent.toLocaleString()} | Savings Rate: ${burn.netSavingsRate}%\n` +
    `• Recurring Bills Detected: ${bills.length}`
  );
}

export async function evaluateBeforeYouBuy(
  itemName: string,
  price: number,
  lang: BuddyLanguage = 'en'
): Promise<{ verdict: 'AFFORDABLE' | 'WAIT' | 'RISK'; explanation: string }> {
  const [nw, accounts, emiSafety, goals, profile] = await Promise.all([
    getNetWorthSummaryV2(),
    getAccounts(),
    getEMISafety(),
    getGoalsV2(),
    getProfileV2(),
  ]);
  const c = profile.currency || '₹';
  const accountCash = accounts
    .filter((a) => a.type !== 'credit_card')
    .reduce((s, a) => s + a.currentBalance, 0);
  const liquid = Math.max(nw.liquidCash, accountCash);
  const afterPurchase = liquid - price;
  const activeGoal = goals[0];

  if (liquid <= 0 || afterPurchase < 0) {
    return {
      verdict: 'RISK',
      explanation:
        lang === 'ta'
          ? `${itemName} (${c}${price.toLocaleString()}) வாங்க உங்கள் கையிருப்பு ${c}${liquid.toLocaleString()} போதாது. மாதம் சேமித்து வாங்குவது சிறந்தது.`
          : `Hold off on ${itemName} (${c}${price.toLocaleString()}). Your tracked liquid cash is ${c}${liquid.toLocaleString()}, so buying now could dip into credit or essentials. Try saving ${c}${Math.ceil(price / 3).toLocaleString()}/mo for 3 months.`,
    };
  }

  if (nw.emergencyFundRunwayMonths < 3 || emiSafety.percentage > 40) {
    return {
      verdict: 'WAIT',
      explanation:
        lang === 'ta'
          ? `${itemName} (${c}${price.toLocaleString()}) வாங்கலாம், ஆனால் அவசர நிதி (${nw.emergencyFundRunwayMonths} மாதங்கள்) குறைவாக உள்ளது.`
          : `You have the cash (${c}${liquid.toLocaleString()}), but your emergency runway is ${nw.emergencyFundRunwayMonths} mos and DTI is ${emiSafety.percentage}%. Consider waiting or splitting into 2–3 months of savings${activeGoal ? ` so your "${activeGoal.name}" goal stays on track` : ''}.`,
    };
  }

  return {
    verdict: 'AFFORDABLE',
    explanation:
      lang === 'ta'
        ? `நல்லது! ${itemName} (${c}${price.toLocaleString()}) வாங்கினாலும் ${c}${afterPurchase.toLocaleString()} கையிருப்பு இருக்கும்.`
        : `Looks safe! After ${itemName} (${c}${price.toLocaleString()}), you still keep ${c}${afterPurchase.toLocaleString()} liquid cash with ${nw.emergencyFundRunwayMonths} mos runway.`,
  };
}

export async function answerFinanceQuestion(
  question: string,
  lang: BuddyLanguage = 'en'
): Promise<string> {
  const q = question.toLowerCase();
  const [burn, groups, daily, bills, emis, goals, profile] = await Promise.all([
    getBurnRateSummary('30d'),
    getSpendingByGroup('30d'),
    getDailyLimitStatus(),
    detectRecurringBills(),
    getEmisV2(),
    getGoalsV2(),
    getProfileV2(),
  ]);
  const c = profile.currency || '₹';

  if (q.includes('today') || q.includes('daily') || q.includes('spend today') || q.includes('இன்று')) {
    return lang === 'ta'
      ? `இன்று நீங்கள் ${c}${daily.remainingToday.toLocaleString()} வரை செலவு செய்யலாம் (வரம்பு: ${c}${daily.dailyLimit.toLocaleString()}).`
      : `You can safely spend ${c}${Math.max(0, daily.remainingToday).toLocaleString()} more today (limit ${c}${daily.dailyLimit.toLocaleString()}, spent ${c}${daily.todaySpent.toLocaleString()}).`;
  }

  if (q.includes('subscription') || q.includes('waste') || q.includes('leak') || q.includes('bill')) {
    if (bills.length === 0) {
      return 'No repeating subscription leaks detected yet. Add Rent/Recharge/OTT in Bills & Alerts to track them.';
    }
    const top = bills.slice(0, 3).map((b) => `• ${b.merchant}: ${c}${b.amount.toLocaleString()}`).join('\n');
    return `Here are your top recurring charges:\n${top}\n\nPause or cancel any you didn't use this month.`;
  }

  if (q.includes('what if') || q.includes('save') || q.includes('goal') || q.includes('bike')) {
    const g = goals[0];
    if (!g) {
      return `Saving an extra ${c}2,000/month builds ${c}24,000 in 1 year and ${c}1,20,000 in 5 years (before returns)!`;
    }
    const remaining = Math.max(0, g.targetAmount - g.currentSaved);
    const monthsAt5k = Math.ceil(remaining / 5000);
    return `For "${g.name}" (${c}${remaining.toLocaleString()} remaining): saving ${c}5,000/mo finishes it in ~${monthsAt5k} months; adding +${c}2,000/mo cuts it to ~${Math.ceil(remaining / 7000)} months!`;
  }

  if (q.includes('card') || q.includes('emi') || q.includes('debt') || q.includes('loan')) {
    if (emis.length === 0) return 'You have 0 active EMIs logged — great debt position!';
    const sorted = [...emis].sort((a, b) => b.interestRate - a.interestRate);
    return `Avalanche tip: prioritize "${sorted[0].loanName}" (${sorted[0].interestRate}% p.a., ${c}${sorted[0].emiAmount.toLocaleString()}/mo) first to save the maximum interest.`;
  }

  const topGroup = groups[0];
  return (
    `Over the last 30 days:\n` +
    `• Total Spent: ${c}${burn.totalSpent.toLocaleString()} | Income: ${c}${burn.totalIncome.toLocaleString()}\n` +
    `• Savings Rate: ${burn.netSavingsRate}%\n` +
    (topGroup ? `• Top Area: ${topGroup.group} (${c}${topGroup.amount.toLocaleString()})\n` : '') +
    `\nAsk me "How much can I spend today?", "What subscriptions am I paying?", or test a purchase in Before You Buy!`
  );
}
