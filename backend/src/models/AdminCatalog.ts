import mongoose, { Document, Schema } from 'mongoose';

export interface IAdminTeam extends Document {
  shortName: string;
  name: string;
  color: string;
  logoText?: string;
  city?: string;
  players: string[];
  updatedAt: Date;
}

const AdminTeamSchema = new Schema<IAdminTeam>(
  {
    shortName: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    color: { type: String, required: true, default: '#38BDF8' },
    logoText: { type: String, default: '' },
    city: { type: String, default: '' },
    players: { type: [String], default: [] },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const AdminTeam = mongoose.model<IAdminTeam>('AdminTeam', AdminTeamSchema);

export interface IAdminPlayer extends Document {
  name: string;
  teamShortName: string;
  role: string;
  battingStyle: string;
  bowlingStyle: string;
  updatedAt: Date;
}

const AdminPlayerSchema = new Schema<IAdminPlayer>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    teamShortName: { type: String, required: true, uppercase: true, trim: true },
    role: { type: String, required: true, default: 'Batter' },
    battingStyle: { type: String, default: 'Right-hand bat' },
    bowlingStyle: { type: String, default: 'Right-arm medium' },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const AdminPlayer = mongoose.model<IAdminPlayer>('AdminPlayer', AdminPlayerSchema);

export interface IAdminSeries extends Document {
  seriesId: string;
  name: string;
  format: 'T20' | 'ODI' | 'TEST';
  matchCategory: 'International' | 'League' | 'Domestic' | 'Women';
  status: string;
  seriesScore: string;
  totalMatches: number;
  updatedAt: Date;
}

const AdminSeriesSchema = new Schema<IAdminSeries>(
  {
    seriesId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    format: { type: String, enum: ['T20', 'ODI', 'TEST'], default: 'T20' },
    matchCategory: {
      type: String,
      enum: ['International', 'League', 'Domestic', 'Women'],
      default: 'League',
    },
    status: { type: String, default: 'Ongoing' },
    seriesScore: { type: String, default: '0-0' },
    totalMatches: { type: Number, default: 3 },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const AdminSeries = mongoose.model<IAdminSeries>('AdminSeries', AdminSeriesSchema);

export interface IStandingsOverride extends Document {
  format: 'T20' | 'ODI' | 'TEST';
  shortName: string;
  team: string;
  matchCategory: 'International' | 'League' | 'Domestic' | 'Women';
  color: string;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  points: number;
  nrr: string;
  updatedAt: Date;
}

const StandingsOverrideSchema = new Schema<IStandingsOverride>(
  {
    format: { type: String, enum: ['T20', 'ODI', 'TEST'], required: true },
    shortName: { type: String, required: true, uppercase: true, trim: true },
    team: { type: String, required: true },
    matchCategory: {
      type: String,
      enum: ['International', 'League', 'Domestic', 'Women'],
      default: 'League',
    },
    color: { type: String, default: '#38BDF8' },
    played: { type: Number, default: 0 },
    won: { type: Number, default: 0 },
    lost: { type: Number, default: 0 },
    drawn: { type: Number, default: 0 },
    points: { type: Number, default: 0 },
    nrr: { type: String, default: '+0.000' },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

StandingsOverrideSchema.index({ format: 1, shortName: 1 }, { unique: true });

export const StandingsOverride = mongoose.model<IStandingsOverride>(
  'StandingsOverride',
  StandingsOverrideSchema
);
