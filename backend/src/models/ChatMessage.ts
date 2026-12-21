import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IChatMessage extends Document {
  userId: Types.ObjectId;
  userName: string;
  matchId: string;
  text: string;
  timestamp: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    matchId: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

ChatMessageSchema.index({ matchId: 1, timestamp: -1 });

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', ChatMessageSchema);
