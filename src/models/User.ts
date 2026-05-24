import mongoose, { Document, Schema } from 'mongoose';

export enum UserRole {
    NORMAL = 'normal',
    PREMIUM = 'premium',
    ADMIN = 'admin'
}

export interface IUser extends Document {
    azureId: string;
    email: string;
    displayName: string;
    role: UserRole;
    isBlocked: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const userSchema = new Schema<IUser>(
    {
        azureId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        displayName: {
            type: String,
            required: true,
            trim: true
        },
        role: {
            type: String,
            enum: Object.values(UserRole),
            default: UserRole.NORMAL
        },
        isBlocked: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

userSchema.index({ email: 1 });
userSchema.index({ role: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
