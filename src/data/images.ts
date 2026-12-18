export const MEDIA_ASSETS = {
  heroCanteen: '/src/assets/images/hero_campus_canteen_1797580675920.jpg',
  masalaDosa: '/src/assets/images/dish_masala_dosa_1797580678558.jpg',
  chickenBiryani: '/src/assets/images/dish_chicken_biryani_1797580676204.jpg',
  sambarMeals: '/src/assets/images/dish_sambar_meals_1797580679205.jpg',
  noodlesBowl: '/src/assets/images/dish_noodles_bowl_1797580679753.jpg',
  snacksCoffee: '/src/assets/images/dish_snacks_coffee_1797580680884.jpg',
} as const;

export const IMAGE_PRESET_OPTIONS = [
  { label: 'Masala Dosa & Chutney', value: MEDIA_ASSETS.masalaDosa },
  { label: 'Dum Biryani & Raita', value: MEDIA_ASSETS.chickenBiryani },
  { label: 'South Indian Lunch Meals', value: MEDIA_ASSETS.sambarMeals },
  { label: 'Wok Hakka Noodles', value: MEDIA_ASSETS.noodlesBowl },
  { label: 'Filter Coffee & Snacks', value: MEDIA_ASSETS.snacksCoffee },
] as const;
