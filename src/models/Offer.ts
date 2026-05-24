import mongoose, { Document, Schema, Types } from 'mongoose';

export enum DiscountType {
    PERCENTAGE = 'percentage',
    FIXED = 'fixed'
}

export interface IOffer extends Document {
    name: string;
    description: string;
    discountType: DiscountType;
    discountValue: number;
    productIds?: Types.ObjectId[];
    categoryIds?: string[];
    minOrderAmount?: number;
    maxDiscountAmount?: number;
    code?: string;
    startDate: Date;
    endDate: Date;
    isActive: boolean;
    isPremiumOnly: boolean;
    usageLimit?: number;
    usageCount: number;
    createdAt: Date;
    updatedAt: Date;
}

const offerSchema = new Schema<IOffer>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        description: {
            type: String,
            required: true
        },
        discountType: {
            type: String,
            enum: Object.values(DiscountType),
            required: true
        },
        discountValue: {
            type: Number,
            required: true,
            min: 0
        },
        productIds: [{
            type: Schema.Types.ObjectId,
            ref: 'Product'
        }],
        categoryIds: [{
            type: String
        }],
        minOrderAmount: {
            type: Number,
            min: 0
        },
        maxDiscountAmount: {
            type: Number,
            min: 0
        },
        code: {
            type: String,
            unique: true,
            sparse: true,
            uppercase: true,
            trim: true
        },
        startDate: {
            type: Date,
            required: true
        },
        endDate: {
            type: Date,
            required: true
        },
        isActive: {
            type: Boolean,
            default: true
        },
        isPremiumOnly: {
            type: Boolean,
            default: true
        },
        usageLimit: {
            type: Number,
            min: 0
        },
        usageCount: {
            type: Number,
            default: 0,
            min: 0
        }
    },
    {
        timestamps: true
    }
);

offerSchema.index({ isActive: 1, startDate: 1, endDate: 1 });
offerSchema.index({ code: 1 });
offerSchema.index({ isPremiumOnly: 1 });

export const Offer = mongoose.model<IOffer>('Offer', offerSchema);
