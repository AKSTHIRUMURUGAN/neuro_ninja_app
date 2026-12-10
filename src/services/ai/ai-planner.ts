import type { AiModuleKey, PermissionCategory } from './ai-permissions';
import type { NinjaVoiceIntent } from './voice-agent-tools';

export interface MultiModulePlanStep {
  id: string;
  module: AiModuleKey;
  permissionCategory: PermissionCategory;
  description: string;
  selected: boolean;
  intent: NinjaVoiceIntent;
}

export interface MultiModulePlan {
  id: string;
  planTitle: string;
  summary: string;
  steps: MultiModulePlanStep[];
}

export function buildMultiModulePlanFromPrompt(prompt: string): MultiModulePlan | null {
  const lower = prompt.toLowerCase();

  // Scenario 1: Exam / Study Plan
  if (/(exam|study\s*plan|prepare\s+for|revision\s*plan)/i.test(lower)) {
    const topicMatch = prompt.match(/(?:for|exam\s+in|study)\s+([a-z0-9\s]{3,40})/i);
    const topic = topicMatch?.[1]?.trim() || 'Upcoming Exam';
    return {
      id: `plan_${Date.now()}`,
      planTitle: `Study Plan: ${topic}`,
      summary: 'Creates focused study blocks, practice tasks, a daily reminder, and distraction guardrails.',
      steps: [
        {
          id: 'step_1',
          module: 'tasks',
          permissionCategory: 'B',
          description: `Add high-priority task: "Review core syllabus for ${topic}"`,
          selected: true,
          intent: {
            intent: 'ADD_TASK',
            title: `Review core syllabus for ${topic}`,
            priority: 'high',
            reply: '',
          },
        },
        {
          id: 'step_2',
          module: 'calendar',
          permissionCategory: 'B',
          description: `Schedule 60-min Calendar study block at 6:00 PM`,
          selected: true,
          intent: {
            intent: 'CREATE_CALENDAR_BLOCK',
            title: `Deep Study: ${topic}`,
            timeText: '6:00 pm',
            minutes: 60,
            reply: '',
          },
        },
        {
          id: 'step_3',
          module: 'reminders',
          permissionCategory: 'B',
          description: `Set study reminder at 5:50 PM`,
          selected: true,
          intent: {
            intent: 'CREATE_REMINDER',
            title: `Prepare desk for ${topic} study`,
            timeText: '5:50 pm',
            reply: '',
          },
        },
        {
          id: 'step_4',
          module: 'blocker',
          permissionCategory: 'C',
          description: `Set Instagram daily quota to 20 mins during exam prep (Sensitive)`,
          selected: true,
          intent: {
            intent: 'SET_APP_QUOTA',
            appName: 'Instagram',
            minutes: 20,
            reply: '',
          },
        },
      ],
    };
  }

  // Scenario 2: Sleep 11 PM to 6 AM Reset
  if (/(sleep\s*11|sleep\s+at\s+11|wake\s+at\s+6|sleep\s+routine)/i.test(lower)) {
    return {
      id: `plan_${Date.now()}`,
      planTitle: '11 PM – 6 AM Sleep & Wind-Down Plan',
      summary: 'Sets wind-down reminder, enables night eye protection, and schedules a 6:00 AM wake alarm.',
      steps: [
        {
          id: 'step_sleep_1',
          module: 'reminders',
          permissionCategory: 'B',
          description: 'Set wind-down reminder at 10:30 PM',
          selected: true,
          intent: {
            intent: 'CREATE_REMINDER',
            title: 'Night Wind-Down: Screens off soon',
            timeText: '10:30 pm',
            reply: '',
          },
        },
        {
          id: 'step_sleep_2',
          module: 'eye_protection',
          permissionCategory: 'C',
          description: 'Enable Night Warm Filter & 20-20-20 Eye Care schedule (Sensitive)',
          selected: true,
          intent: {
            intent: 'SCHEDULE_EYE_COMFORT',
            title: 'Night Warm Schedule 22:00-06:00',
            reply: '',
          },
        },
        {
          id: 'step_sleep_3',
          module: 'reminders',
          permissionCategory: 'B',
          description: 'Create 6:00 AM Morning Alarm',
          selected: true,
          intent: {
            intent: 'CREATE_ALARM',
            title: 'Morning Wakeup',
            timeText: '6:00 am',
            reply: '',
          },
        },
      ],
    };
  }

  // Scenario 3: Save Money / Monthly Savings Goal
  if (/(save\s*₹?\s*\d+|savings\s+plan|cut\s+spending)/i.test(lower)) {
    const amtMatch = prompt.match(/₹?\s*(\d{3,7})/);
    const amount = amtMatch ? Number(amtMatch[1]) : 10000;
    return {
      id: `plan_${Date.now()}`,
      planTitle: `Monthly Savings Plan (₹${amount.toLocaleString('en-IN')})`,
      summary: 'Creates a tracked savings goal and schedules a weekly finance check-in.',
      steps: [
        {
          id: 'step_fin_1',
          module: 'finance',
          permissionCategory: 'C',
          description: `Create Savings Goal for ₹${amount.toLocaleString('en-IN')} (Sensitive)`,
          selected: true,
          intent: {
            intent: 'CREATE_GOAL',
            title: 'Monthly Savings Target',
            amount,
            reply: '',
          },
        },
        {
          id: 'step_fin_2',
          module: 'reminders',
          permissionCategory: 'B',
          description: 'Set Sunday 7:00 PM weekly spend review reminder',
          selected: true,
          intent: {
            intent: 'CREATE_REMINDER',
            title: 'Weekly Neuro Finance Spend Check',
            timeText: '7:00 pm',
            reply: '',
          },
        },
      ],
    };
  }

  return null;
}
