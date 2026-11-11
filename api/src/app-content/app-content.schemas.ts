import { z } from "zod";

export const ASSET_TYPES = [
  "gallery",
  "banner",
  "action",
  "quick_action",
  "recipe",
  "diet_item"
] as const;

export const APP_PERMISSIONS: ReadonlyArray<readonly [string, string, number]> = [
  ["online_training", "Enable Online Training", 0],
  ["workout_analysis", "Enable Workout Analysis", 1],
  ["cardio_analysis", "Enable Cardio Analysis", 1],
  ["volume_graph", "Enable Volume Graph", 1],
  ["personal_training", "Enable Personal Training", 1],
  ["qr_code", "Enable QR Code", 1],
  ["diet_plan", "Enable Diet Plan", 1],
  ["workout_plan", "Enable Workout Plan", 1],
  ["parq_form", "Enable PAR-Q Form", 1],
  ["recipes", "Enable Recipes", 1],
  ["batch_info", "Enable Batch Information", 1],
  ["appointments", "Enable Appointments", 1],
  ["live_traffic", "Gym Live Traffic", 1],
  ["show_diary", "Show Diary", 1],
  ["show_diary_video", "Show Diary Video", 1],
  ["freeze_memberships", "Enable Freezing Of Memberships", 1],
  ["add_food", "Can Add Food", 1],
  ["edit_meal", "Can Edit Meal", 1],
  ["calorie_breakdown", "Show Calories Breakdown", 1],
  ["book_appointment", "Can Book Appointment", 1],
  ["trainer_call", "Can Trainer Call", 1],
  ["whatsapp_trainer", "Can WhatsApp Trainer", 1],
  ["refer_friend", "Can Refer Friend", 1],
  ["sign_up", "Can Sign Up", 1],
  ["browse_plans", "Show Browse Plan Option", 1],
  ["slot_datewise_history", "Show Slot Datewise Order History", 1],
  ["cartnote_address", "Cart Note Address Support", 1],
  ["show_subscription_price", "Show Subscription Price", 1],
  ["community", "Enable Community", 1],
  ["challenges", "Enable Challenges", 1],
  ["leaderboard", "Enable Leaderboard", 1],
  ["wallet", "Enable Wallet", 1],
  ["store", "Enable Store", 1]
];

const PERMISSION_KEYS = APP_PERMISSIONS.map(([key]) => key) as [string, ...string[]];

export const SOCIAL_KEYS = [
  "facebook",
  "instagram",
  "twitter",
  "youtube",
  "video",
  "linkedin",
  "whatsapp"
] as const;

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const assetListQuerySchema = z
  .object({
    type: z.enum(ASSET_TYPES),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

const assetFields = {
  title: z.string().trim().min(1, "Title is required").max(160),
  body: optionalText(2000),
  image: optionalText(500),
  sortOrder: z.number().int().min(0).optional(),
  active: z.boolean().optional()
};

export const createAssetSchema = z
  .object({
    type: z.enum(ASSET_TYPES),
    ...assetFields
  })
  .strict();

export const updateAssetSchema = z
  .object(assetFields)
  .partial()
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const permissionsSchema = z
  .object({
    values: z.partialRecord(z.enum(PERMISSION_KEYS), z.boolean()).optional(),
    food_type: z.enum(["All", "Vegetarian", "Non-Vegetarian"]).optional(),
    trainer_prefix: optionalText(40),
    customer_prefix: optionalText(40)
  })
  .strict();

export const socialLinksSchema = z
  .object({
    facebook: optionalText(300),
    instagram: optionalText(300),
    twitter: optionalText(300),
    youtube: optionalText(300),
    video: optionalText(300),
    linkedin: optionalText(300),
    whatsapp: optionalText(300)
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type AssetListQuery = z.infer<typeof assetListQuerySchema>;
export type CreateAssetInput = z.infer<typeof createAssetSchema>;
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;
export type PermissionsInput = z.infer<typeof permissionsSchema>;
export type SocialLinksInput = z.infer<typeof socialLinksSchema>;
