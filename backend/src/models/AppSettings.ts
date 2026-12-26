import mongoose, { Document, Schema } from 'mongoose';

export interface IAppSettings extends Document {
  key: string;
  simulatorIntervalMs: number;
  aiCommentaryEnabled: boolean;
  chatRateLimitMax: number;
  blockedWords: string[];
  maintenanceBanner: string;
  announcementBanner: string;
  featuredMatchId: string;
  updatedAt: Date;
}

const AppSettingsSchema = new Schema<IAppSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    simulatorIntervalMs: { type: Number, default: 3000, min: 1000, max: 30000 },
    aiCommentaryEnabled: { type: Boolean, default: true },
    chatRateLimitMax: { type: Number, default: 5, min: 1, max: 30 },
    blockedWords: { type: [String], default: [] },
    maintenanceBanner: { type: String, default: '' },
    announcementBanner: { type: String, default: '' },
    featuredMatchId: { type: String, default: 'demo' },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const AppSettings = mongoose.model<IAppSettings>('AppSettings', AppSettingsSchema);

export async function getOrCreateAppSettings(): Promise<IAppSettings> {
  let doc = await AppSettings.findOne({ key: 'global' });
  if (!doc) {
    try {
      doc = await AppSettings.create({ key: 'global' });
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
        doc = await AppSettings.findOne({ key: 'global' });
      } else {
        throw err;
      }
    }
  }
  return doc!;
}
