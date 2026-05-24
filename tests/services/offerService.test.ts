import { offerService } from '../../src/services/offerService';
import { Offer, DiscountType } from '../../src/models';
import mongoose from 'mongoose';

describe('OfferService', () => {
    const validOfferInput = {
        name: 'Test Offer',
        description: 'Test description',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 20,
        startDate: new Date(),
        endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
        isPremiumOnly: true
    };

    describe('create', () => {
        it('should create a new offer', async () => {
            const offer = await offerService.create(validOfferInput);

            expect(offer).toBeDefined();
            expect(offer.name).toBe(validOfferInput.name);
            expect(offer.discountValue).toBe(20);
            expect(offer.isActive).toBe(true);
        });

        it('should create offer with code', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                code: 'SUMMER20'
            });

            expect(offer.code).toBe('SUMMER20');
        });

        it('should throw error for percentage over 100', async () => {
            await expect(
                offerService.create({
                    ...validOfferInput,
                    discountValue: 150
                })
            ).rejects.toThrow('Percentage discount cannot exceed 100%');
        });

        it('should throw error if end date before start date', async () => {
            await expect(
                offerService.create({
                    ...validOfferInput,
                    startDate: new Date(),
                    endDate: new Date(Date.now() - 1000)
                })
            ).rejects.toThrow('End date must be after start date');
        });

        it('should throw error for duplicate code', async () => {
            await offerService.create({ ...validOfferInput, code: 'UNIQUE' });

            await expect(
                offerService.create({ ...validOfferInput, code: 'UNIQUE' })
            ).rejects.toThrow('Offer code already exists');
        });
    });

    describe('findById', () => {
        it('should find offer by ID', async () => {
            const created = await offerService.create(validOfferInput);
            const found = await offerService.findById(created._id.toString());

            expect(found._id.toString()).toBe(created._id.toString());
        });

        it('should throw error for non-existent offer', async () => {
            const fakeId = '507f1f77bcf86cd799439011';
            await expect(offerService.findById(fakeId)).rejects.toThrow('Offer not found');
        });
    });

    describe('findByCode', () => {
        it('should find offer by code', async () => {
            await offerService.create({ ...validOfferInput, code: 'FINDME' });
            const found = await offerService.findByCode('FINDME');

            expect(found.code).toBe('FINDME');
        });

        it('should be case insensitive', async () => {
            await offerService.create({ ...validOfferInput, code: 'CASECODE' });
            const found = await offerService.findByCode('casecode');
            expect(found.code).toBe('CASECODE');
        });

        it('should throw NotFoundError for non-existent code', async () => {
            await expect(offerService.findByCode('NOCODE')).rejects.toThrow('Offer not found');
        });
    });

    describe('findActiveOffers', () => {
        beforeEach(async () => {
            // Create various offers
            await Offer.create([
                { ...validOfferInput, name: 'Premium Offer', isPremiumOnly: true },
                { ...validOfferInput, name: 'Public Offer', isPremiumOnly: false },
                { ...validOfferInput, name: 'Expired', endDate: new Date(Date.now() - 1000) },
                { ...validOfferInput, name: 'Inactive', isActive: false }
            ]);
        });

        it('should return all active offers for premium users', async () => {
            const offers = await offerService.findActiveOffers(true);

            expect(offers.length).toBe(2);
            expect(offers.some(o => o.name === 'Premium Offer')).toBe(true);
            expect(offers.some(o => o.name === 'Public Offer')).toBe(true);
        });

        it('should return only non-premium offers for regular users', async () => {
            const offers = await offerService.findActiveOffers(false);

            expect(offers.length).toBe(1);
            expect(offers[0].name).toBe('Public Offer');
        });
    });

    describe('validateOffer', () => {
        it('should return valid for active, current offer', async () => {
            const offer = await offerService.create(validOfferInput);
            const result = await offerService.validateOffer(offer._id.toString());

            expect(result.valid).toBe(true);
        });

        it('should return invalid for inactive offer', async () => {
            const offer = await Offer.create({ ...validOfferInput, isActive: false });
            const result = await offerService.validateOffer(offer._id.toString());

            expect(result.valid).toBe(false);
            expect(result.reason).toBe('Offer is not active');
        });

        it('should return invalid for expired offer', async () => {
            const offer = await Offer.create({
                ...validOfferInput,
                endDate: new Date(Date.now() - 1000)
            });
            const result = await offerService.validateOffer(offer._id.toString());

            expect(result.valid).toBe(false);
            expect(result.reason).toBe('Offer has expired');
        });

        it('should return invalid for offer not yet started', async () => {
            const offer = await Offer.create({
                ...validOfferInput,
                startDate: new Date(Date.now() + 86400000),
                endDate: new Date(Date.now() + 172800000)
            });
            const result = await offerService.validateOffer(offer._id.toString());

            expect(result.valid).toBe(false);
            expect(result.reason).toBe('Offer has not started yet');
        });
    });

    describe('calculateDiscount', () => {
        it('should calculate percentage discount', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                discountType: DiscountType.PERCENTAGE,
                discountValue: 20
            });

            const discount = await offerService.calculateDiscount(offer._id.toString(), 100);

            expect(discount).toBe(20);
        });

        it('should calculate fixed discount', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                discountType: DiscountType.FIXED,
                discountValue: 15
            });

            const discount = await offerService.calculateDiscount(offer._id.toString(), 100);

            expect(discount).toBe(15);
        });

        it('should apply max discount cap', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                discountType: DiscountType.PERCENTAGE,
                discountValue: 50,
                maxDiscountAmount: 25
            });

            const discount = await offerService.calculateDiscount(offer._id.toString(), 100);

            expect(discount).toBe(25);
        });

        it('should throw error for order below minimum', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                minOrderAmount: 50
            });

            await expect(
                offerService.calculateDiscount(offer._id.toString(), 30)
            ).rejects.toThrow('Minimum order amount is 50');
        });

        it('should increment usage count', async () => {
            const offer = await offerService.create(validOfferInput);

            await offerService.calculateDiscount(offer._id.toString(), 100);
            const updated = await offerService.findById(offer._id.toString());

            expect(updated.usageCount).toBe(1);
        });
    });

    describe('update', () => {
        it('should update offer fields successfully', async () => {
            const created = await offerService.create(validOfferInput);
            const updated = await offerService.update(created._id.toString(), { name: 'Updated Name', discountValue: 30 });
            expect(updated.name).toBe('Updated Name');
            expect(updated.discountValue).toBe(30);
        });

        it('should throw error on update for percentage over 100', async () => {
            const created = await offerService.create(validOfferInput);
            await expect(
                offerService.update(created._id.toString(), { discountType: DiscountType.PERCENTAGE, discountValue: 150 })
            ).rejects.toThrow('Percentage discount cannot exceed 100%');
        });

        it('should throw error on update if end date before start date', async () => {
            const created = await offerService.create(validOfferInput);
            await expect(
                offerService.update(created._id.toString(), { startDate: new Date(), endDate: new Date(Date.now() - 1000) })
            ).rejects.toThrow('End date must be after start date');
        });

        it('should throw error if updating code to an existing duplicate code', async () => {
            await offerService.create({ ...validOfferInput, code: 'CODE1' });
            const created = await offerService.create({ ...validOfferInput, code: 'CODE2' });
            await expect(
                offerService.update(created._id.toString(), { code: 'CODE1' })
            ).rejects.toThrow('Offer code already exists');
        });
    });

    describe('delete', () => {
        it('should delete existing offer', async () => {
            const created = await offerService.create(validOfferInput);
            await offerService.delete(created._id.toString());
            await expect(offerService.findById(created._id.toString())).rejects.toThrow('Offer not found');
        });
    });

    describe('validateOffer extra checks', () => {
        it('should fail if usage limit is reached', async () => {
            const offer = await Offer.create({ ...validOfferInput, usageLimit: 5, usageCount: 5 });
            const result = await offerService.validateOffer(offer._id.toString());
            expect(result.valid).toBe(false);
            expect(result.reason).toBe('Offer usage limit reached');
        });

        it('should fail and return offer not found on error', async () => {
            const result = await offerService.validateOffer('invalid-id');
            expect(result.valid).toBe(false);
            expect(result.reason).toBe('Offer not found');
        });
    });

    describe('calculateDiscount extra checks', () => {
        it('should cap discount to order total', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                discountType: DiscountType.FIXED,
                discountValue: 150
            });
            const discount = await offerService.calculateDiscount(offer._id.toString(), 100);
            expect(discount).toBe(100);
        });

        it('should throw error if validation fails', async () => {
            const offer = await Offer.create({ ...validOfferInput, isActive: false });
            await expect(
                offerService.calculateDiscount(offer._id.toString(), 100)
            ).rejects.toThrow('Offer is not active');
        });
    });

    describe('findAll', () => {
        it('should return all offers paginated', async () => {
            await offerService.create(validOfferInput);
            const result = await offerService.findAll({ page: 1, limit: 10 });
            expect(result.offers.length).toBeGreaterThan(0);
            expect(result.total).toBeGreaterThan(0);
        });
    });

    describe('create with productIds', () => {
        it('should support productIds list', async () => {
            const offer = await offerService.create({
                ...validOfferInput,
                productIds: [new mongoose.Types.ObjectId().toString()]
            });
            expect(offer.productIds!.length).toBe(1);
        });
    });

    describe('update with productIds', () => {
        it('should support updating productIds list', async () => {
            const created = await offerService.create(validOfferInput);
            const updated = await offerService.update(created._id.toString(), {
                productIds: [new mongoose.Types.ObjectId().toString()]
            });
            expect(updated.productIds!.length).toBe(1);
        });
    });
});
