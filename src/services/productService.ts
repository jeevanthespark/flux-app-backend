import { Product, IProduct } from '../models';
import { NotFoundError, BadRequestError } from '../middleware';
import { logger } from '../utils/logger';
import { Types } from 'mongoose';

export interface CreateProductInput {
    name: string;
    description: string;
    price: number;
    discountedPrice?: number;
    category: string;
    imageUrl: string;
    stock: number;
}

export interface UpdateProductInput extends Partial<CreateProductInput> {
    isActive?: boolean;
}

export interface ProductQuery {
    page?: number;
    limit?: number;
    category?: string;
    minPrice?: number;
    maxPrice?: number;
    search?: string;
    isActive?: boolean;
    sortBy?: 'price' | 'name' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
}

export const productService = {
    async findById(id: string): Promise<IProduct> {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestError('Invalid product ID');
        }

        const product = await Product.findById(id);
        if (!product) {
            throw new NotFoundError('Product not found');
        }
        return product;
    },

    async findAll(query: ProductQuery = {}): Promise<{
        products: IProduct[];
        total: number;
        page: number;
        totalPages: number;
    }> {
        const {
            page = 1,
            limit = 20,
            category,
            minPrice,
            maxPrice,
            search,
            isActive = true,
            sortBy = 'createdAt',
            sortOrder = 'desc'
        } = query;

        const skip = (page - 1) * limit;

        // Build filter
        const filter: Record<string, unknown> = { isActive };

        if (category) {
            filter.category = category;
        }

        if (minPrice !== undefined || maxPrice !== undefined) {
            filter.price = {};
            if (minPrice !== undefined) (filter.price as Record<string, number>).$gte = minPrice;
            if (maxPrice !== undefined) (filter.price as Record<string, number>).$lte = maxPrice;
        }

        if (search) {
            filter.$text = { $search: search };
        }

        // Build sort
        const sort: Record<string, 1 | -1> = {};
        sort[sortBy] = sortOrder === 'asc' ? 1 : -1;

        const [products, total] = await Promise.all([
            Product.find(filter).skip(skip).limit(limit).sort(sort),
            Product.countDocuments(filter)
        ]);

        return {
            products,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        };
    },

    async getCategories(): Promise<string[]> {
        return Product.distinct('category', { isActive: true });
    },

    async create(input: CreateProductInput): Promise<IProduct> {
        if (input.price < 0) {
            throw new BadRequestError('Price cannot be negative');
        }

        if (input.stock < 0) {
            throw new BadRequestError('Stock cannot be negative');
        }

        const product = await Product.create(input);
        logger.info('Product created', { productId: product._id, name: product.name });
        return product;
    },

    async update(id: string, input: UpdateProductInput): Promise<IProduct> {
        const product = await this.findById(id);

        if (input.price !== undefined && input.price < 0) {
            throw new BadRequestError('Price cannot be negative');
        }

        if (input.stock !== undefined && input.stock < 0) {
            throw new BadRequestError('Stock cannot be negative');
        }

        Object.assign(product, input);
        await product.save();

        logger.info('Product updated', { productId: product._id });
        return product;
    },

    async delete(id: string): Promise<void> {
        await this.findById(id); // Verify exists
        await Product.findByIdAndDelete(id);
        logger.info('Product deleted', { productId: id });
    },

    async updateStock(id: string, quantity: number): Promise<IProduct> {
        const product = await this.findById(id);

        const newStock = product.stock + quantity;
        if (newStock < 0) {
            throw new BadRequestError('Insufficient stock');
        }

        product.stock = newStock;
        await product.save();

        logger.info('Product stock updated', { productId: id, newStock });
        return product;
    },

    async checkStock(productId: string, requiredQuantity: number): Promise<boolean> {
        const product = await this.findById(productId);
        return product.stock >= requiredQuantity;
    },

    async getLowStockProducts(threshold: number = 10): Promise<IProduct[]> {
        return Product.find({
            isActive: true,
            stock: { $lte: threshold }
        }).sort({ stock: 1 });
    }
};
