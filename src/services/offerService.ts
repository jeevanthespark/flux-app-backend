import { Offer, IOffer, DiscountType } from '../models';
import { NotFoundError, BadRequestError } from '../middleware';
import { logger } from '../utils/logger';
import { Types } from 'mongoose';

export interface CreateOfferInput {
    name: string;
    description: string;
    discountType: DiscountType;
    discountValue: number;
    productIds?: string[];
    categoryIds?: string[];
    minOrderAmount?: number;
    maxDiscountAmount?: number;
    code?: string;
    startDate: Date;
    endDate: Date;
    isPremiumOnly?: boolean;
    usageLimit?: number;
}

export interface UpdateOfferInput extends Partial<CreateOfferInput> {
    isActive?: boolean;
}

export const offerService = {
    async findById(id: string): Promise<IOffer> {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestError('Invalid offer ID');
        }

        const offer = await Offer.findById(id);
        if (!offer) {
            throw new NotFoundError('Offer not found');
        }
        return offer;
    },

    async findByCode(code: string): Promise<IOffer> {
        const offer = await Offer.findOne({ code: code.toUpperCase(), isActive: true });
        if (!offer) {
            throw new NotFoundError('Offer not found');
        }
        return offer;
    },

    async findActiveOffers(isPremiumUser: boolean = false): Promise<IOffer[]> {
        const now = new Date();

        const filter: Record<string, unknown> = {
            isActive: true,
            startDate: { $lte: now },
            endDate: { $gte: now }
        };

        // Non-premium users can only see non-premium offers
        if (!isPremiumUser) {
            filter.isPremiumOnly = false;
        }

        return Offer.find(filter).sort({ createdAt: -1 });
    },

    async findAll(options: {
        page?: number;
        limit?: number;
        isActive?: boolean;
    } = {}): Promise<{ offers: IOffer[]; total: number; page: number; totalPages: number }> {
        const { page = 1, limit = 20, isActive } = options;
        const skip = (page - 1) * limit;

        const filter: Record<string, unknown> = {};
        if (isActive !== undefined) filter.isActive = isActive;

        const [offers, total] = await Promise.all([
            Offer.find(filter).skip(skip).limit(limit).sort({ createdAt: -1 }),
            Offer.countDocuments(filter)
        ]);

        return {
            offers,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        };
    },

    async create(input: CreateOfferInput): Promise<IOffer> {
        // Validate dates
        if (new Date(input.endDate) <= new Date(input.startDate)) {
            throw new BadRequestError('End date must be after start date');
        }

        // Validate discount value
        if (input.discountType === DiscountType.PERCENTAGE && input.discountValue > 100) {
            throw new BadRequestError('Percentage discount cannot exceed 100%');
        }

        // Check for duplicate code
        if (input.code) {
            const existing = await Offer.findOne({ code: input.code.toUpperCase() });
            if (existing) {
                throw new BadRequestError('Offer code already exists');
            }
        }

        const offer = await Offer.create({
            ...input,
            code: input.code?.toUpperCase(),
            productIds: input.productIds?.map(id => new Types.ObjectId(id)),
            isPremiumOnly: input.isPremiumOnly ?? true
        });

        logger.info('Offer created', { offerId: offer._id, name: offer.name });
        return offer;
    },

    async update(id: string, input: UpdateOfferInput): Promise<IOffer> {
        const offer = await this.findById(id);

        if (input.endDate && input.startDate && new Date(input.endDate) <= new Date(input.startDate)) {
            throw new BadRequestError('End date must be after start date');
        }

        if (input.discountType === DiscountType.PERCENTAGE && input.discountValue && input.discountValue > 100) {
            throw new BadRequestError('Percentage discount cannot exceed 100%');
        }

        // Check for duplicate code if changing
        if (input.code && input.code.toUpperCase() !== offer.code) {
            const existing = await Offer.findOne({ code: input.code.toUpperCase() });
            if (existing) {
                throw new BadRequestError('Offer code already exists');
            }
        }

        Object.assign(offer, {
            ...input,
            code: input.code?.toUpperCase() ?? offer.code,
            productIds: input.productIds?.map(id => new Types.ObjectId(id)) ?? offer.productIds
        });

        await offer.save();
        logger.info('Offer updated', { offerId: id });
        return offer;
    },

    async delete(id: string): Promise<void> {
        await this.findById(id); // Verify exists
        await Offer.findByIdAndDelete(id);
        logger.info('Offer deleted', { offerId: id });
    },

    async validateOffer(id: string): Promise<{ valid: boolean; reason?: string }> {
        try {
            const offer = await this.findById(id);
            const now = new Date();

            if (!offer.isActive) {
                return { valid: false, reason: 'Offer is not active' };
            }

            if (offer.startDate > now) {
                return { valid: false, reason: 'Offer has not started yet' };
            }

            if (offer.endDate < now) {
                return { valid: false, reason: 'Offer has expired' };
            }

            if (offer.usageLimit && offer.usageCount >= offer.usageLimit) {
                return { valid: false, reason: 'Offer usage limit reached' };
            }

            return { valid: true };
        } catch (error) {
            return { valid: false, reason: 'Offer not found' };
        }
    },

    async calculateDiscount(offerId: string, orderTotal: number): Promise<number> {
        const offer = await this.findById(offerId);
        const validation = await this.validateOffer(offerId);

        if (!validation.valid) {
            throw new BadRequestError(validation.reason || 'Invalid offer');
        }

        if (offer.minOrderAmount && orderTotal < offer.minOrderAmount) {
            throw new BadRequestError(`Minimum order amount is ${offer.minOrderAmount}`);
        }

        let discount: number;

        if (offer.discountType === DiscountType.PERCENTAGE) {
            discount = (orderTotal * offer.discountValue) / 100;
        } else {
            discount = offer.discountValue;
        }

        // Apply max discount cap if set
        if (offer.maxDiscountAmount && discount > offer.maxDiscountAmount) {
            discount = offer.maxDiscountAmount;
        }

        // Don't let discount exceed order total
        if (discount > orderTotal) {
            discount = orderTotal;
        }

        // Increment usage count atomically
        await Offer.updateOne({ _id: offerId }, { $inc: { usageCount: 1 } });

        return discount;
    }
};
