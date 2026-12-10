export interface IndianFoodItem {
  id: string;
  name: string;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  isVeg: boolean;
}

export const INDIAN_FOODS_DB: IndianFoodItem[] = [
  { id: 'idli', name: 'Idli (Steamed)', servingLabel: '2 pieces', calories: 130, proteinG: 4, carbsG: 26, fatG: 0.6, fibreG: 1.8, isVeg: true },
  { id: 'masala_dosa', name: 'Masala Dosa', servingLabel: '1 dosa', calories: 350, proteinG: 7, carbsG: 52, fatG: 12, fibreG: 3.5, isVeg: true },
  { id: 'plain_dosa', name: 'Plain Dosa', servingLabel: '1 dosa', calories: 170, proteinG: 4, carbsG: 28, fatG: 4.5, fibreG: 1.6, isVeg: true },
  { id: 'sambar', name: 'Sambar', servingLabel: '1 bowl (200ml)', calories: 140, proteinG: 6, carbsG: 20, fatG: 3.5, fibreG: 4.5, isVeg: true },
  { id: 'chapati', name: 'Whole Wheat Chapati / Roti', servingLabel: '2 rotis', calories: 210, proteinG: 6.5, carbsG: 40, fatG: 2.5, fibreG: 5.0, isVeg: true },
  { id: 'dal_tadka', name: 'Dal Tadka', servingLabel: '1 bowl (200g)', calories: 195, proteinG: 10, carbsG: 24, fatG: 6, fibreG: 5.5, isVeg: true },
  { id: 'steamed_rice', name: 'Steamed Rice', servingLabel: '1 cup (180g)', calories: 230, proteinG: 4.5, carbsG: 50, fatG: 0.5, fibreG: 0.8, isVeg: true },
  { id: 'curd', name: 'Plain Curd / Dahi', servingLabel: '1 bowl (150g)', calories: 95, proteinG: 5.5, carbsG: 6.5, fatG: 5, fibreG: 0, isVeg: true },
  { id: 'paneer_bhurji', name: 'Paneer Bhurji', servingLabel: '1 bowl (150g)', calories: 320, proteinG: 18, carbsG: 8, fatG: 24, fibreG: 1.2, isVeg: true },
  { id: 'boiled_eggs', name: 'Boiled Eggs', servingLabel: '2 eggs', calories: 155, proteinG: 13, carbsG: 1.1, fatG: 10.6, fibreG: 0, isVeg: false },
  { id: 'chicken_biryani', name: 'Chicken Biryani', servingLabel: '1 plate (300g)', calories: 490, proteinG: 26, carbsG: 58, fatG: 16, fibreG: 2.4, isVeg: false },
  { id: 'veg_pulao', name: 'Veg Pulao', servingLabel: '1 plate (250g)', calories: 320, proteinG: 7, carbsG: 54, fatG: 8, fibreG: 3.5, isVeg: true },
  { id: 'poha', name: 'Kanda Poha', servingLabel: '1 bowl (180g)', calories: 240, proteinG: 5, carbsG: 42, fatG: 6, fibreG: 2.8, isVeg: true },
  { id: 'upma', name: 'Rava Upma', servingLabel: '1 bowl (180g)', calories: 250, proteinG: 6, carbsG: 40, fatG: 7.5, fibreG: 2.5, isVeg: true },
  { id: 'sprouts', name: 'Moong Sprouts Salad', servingLabel: '1 bowl (120g)', calories: 115, proteinG: 8.5, carbsG: 18, fatG: 0.8, fibreG: 6.0, isVeg: true },
  { id: 'rajma_chawal', name: 'Rajma Chawal', servingLabel: '1 bowl (300g)', calories: 390, proteinG: 14, carbsG: 66, fatG: 7, fibreG: 8.5, isVeg: true },
  { id: 'chole', name: 'Chana Masala / Chole', servingLabel: '1 bowl (200g)', calories: 260, proteinG: 11, carbsG: 36, fatG: 8, fibreG: 7.5, isVeg: true },
  { id: 'grilled_chicken', name: 'Grilled Chicken Breast', servingLabel: '150g', calories: 245, proteinG: 45, carbsG: 0, fatG: 5.5, fibreG: 0, isVeg: false },
  { id: 'fish_curry', name: 'Fish Curry', servingLabel: '1 bowl (200g)', calories: 265, proteinG: 24, carbsG: 8, fatG: 15, fibreG: 1.2, isVeg: false },
  { id: 'oatmeal_milk', name: 'Oats with Milk & Banana', servingLabel: '1 bowl', calories: 290, proteinG: 11, carbsG: 48, fatG: 6, fibreG: 5.5, isVeg: true },
  { id: 'milk_glass', name: 'Toned Milk', servingLabel: '1 glass (250ml)', calories: 150, proteinG: 8, carbsG: 12, fatG: 7.5, fibreG: 0, isVeg: true },
  { id: 'banana', name: 'Banana', servingLabel: '1 medium', calories: 105, proteinG: 1.3, carbsG: 27, fatG: 0.3, fibreG: 3.1, isVeg: true },
  { id: 'peanuts', name: 'Roasted Peanuts', servingLabel: '30g handful', calories: 175, proteinG: 7.8, carbsG: 5.5, fatG: 14.5, fibreG: 2.5, isVeg: true },
];

export interface ExerciseLibraryItem {
  id: string;
  name: string;
  muscleGroup: string;
  mode: 'Home' | 'Gym' | 'Both';
  alternative: string;
  level: 'Beginner' | 'Intermediate';
}

export const EXERCISE_LIBRARY: ExerciseLibraryItem[] = [
  { id: 'brisk_walk', name: 'Brisk Walking', muscleGroup: 'Cardio / Legs', mode: 'Home', alternative: 'Marching in place', level: 'Beginner' },
  { id: 'pushups', name: 'Push-Ups', muscleGroup: 'Chest / Triceps / Core', mode: 'Home', alternative: 'Incline / Wall Push-Ups', level: 'Beginner' },
  { id: 'squats', name: 'Bodyweight Squats', muscleGroup: 'Quads / Glutes', mode: 'Both', alternative: 'Chair Sit-to-Stand', level: 'Beginner' },
  { id: 'plank', name: 'Forearm Plank', muscleGroup: 'Core / Posture', mode: 'Home', alternative: 'Knee Plank', level: 'Beginner' },
  { id: 'surya_namaskar', name: 'Surya Namaskar (Sun Salutation)', muscleGroup: 'Full Body Mobility', mode: 'Home', alternative: 'Gentle Cat-Cow Stretch', level: 'Beginner' },
  { id: 'lunges', name: 'Walking Lunges', muscleGroup: 'Legs / Balance', mode: 'Both', alternative: 'Step-Ups', level: 'Intermediate' },
  { id: 'db_rows', name: 'Dumbbell / Band Rows', muscleGroup: 'Upper Back / Biceps', mode: 'Gym', alternative: 'Towel / Backpack Rows', level: 'Beginner' },
  { id: 'rdl', name: 'Romanian Deadlift', muscleGroup: 'Hamstrings / Glutes', mode: 'Gym', alternative: 'Glute Bridges', level: 'Intermediate' },
  { id: 'jumping_jacks', name: 'Jumping Jacks / HIIT', muscleGroup: 'Cardio Conditioning', mode: 'Home', alternative: 'Low-Impact Step Jacks', level: 'Beginner' },
];

export const MEAL_PLAN_TEMPLATES: Record<
  'veg' | 'non_veg' | 'vegan' | 'hostel',
  { title: string; meals: string[]; grocery: string[] }
> = {
  veg: {
    title: 'Balanced Indian Veg Plan',
    meals: ['Breakfast: Poha + Moong Sprouts', 'Lunch: 2 Chapati + Dal Tadka + Curd', 'Snack: Banana + Roasted Peanuts', 'Dinner: Paneer Bhurji + 2 Chapati'],
    grocery: ['Atta (Wheat)', 'Toor Dal', 'Moong Sprouts', 'Paneer', 'Curd', 'Peanuts', 'Bananas'],
  },
  non_veg: {
    title: 'High-Protein Non-Veg Plan',
    meals: ['Breakfast: 2 Boiled Eggs + Idli/Sambar', 'Lunch: Grilled Chicken + Rice + Curd', 'Snack: Peanuts + Fruit', 'Dinner: Fish Curry / Chicken + 2 Chapati'],
    grocery: ['Eggs', 'Chicken Breast / Fish', 'Rice', 'Atta', 'Idli Batter', 'Curd'],
  },
  vegan: {
    title: 'Plant-Based Indian Plan',
    meals: ['Breakfast: Oats + Banana + Peanuts', 'Lunch: Rajma Chawal + Salad', 'Snack: Sprouts Chaat', 'Dinner: Chole + 2 Chapati'],
    grocery: ['Rolled Oats', 'Rajma', 'Kabuli Chana', 'Moong Sprouts', 'Rice', 'Atta', 'Bananas'],
  },
  hostel: {
    title: 'Hostel / Budget Friendly Plan',
    meals: ['Breakfast: 2 Boiled Eggs / Poha + Banana', 'Lunch: Mess Dal + Rice + Curd', 'Snack: Roasted Peanuts (30g)', 'Dinner: 2 Chapati + Paneer / Egg Bhurji'],
    grocery: ['Roasted Peanuts', 'Bananas', 'Oats', 'Eggs / Sprouts', 'Toned Milk'],
  },
};
