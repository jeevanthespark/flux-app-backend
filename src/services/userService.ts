import { User, IUser, UserRole } from '../models';
import { NotFoundError, ConflictError, BadRequestError } from '../middleware';
import { logger } from '../utils/logger';
import { Types } from 'mongoose';

export interface CreateUserInput {
    azureId: string;
    email: string;
    displayName: string;
    role?: UserRole;
}

export interface UpdateUserRoleInput {
    role: UserRole;
}

export const userService = {
    async findById(id: string): Promise<IUser> {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestError('Invalid user ID');
        }

        const user = await User.findById(id);
        if (!user) {
            throw new NotFoundError('User not found');
        }
        return user;
    },

    async findByAzureId(azureId: string): Promise<IUser | null> {
        return User.findOne({ azureId });
    },

    async findByEmail(email: string): Promise<IUser | null> {
        return User.findOne({ email: email.toLowerCase() });
    },

    async findAll(options: {
        page?: number;
        limit?: number;
        role?: UserRole;
        isBlocked?: boolean;
    } = {}): Promise<{ users: IUser[]; total: number; page: number; totalPages: number }> {
        const { page = 1, limit = 20, role, isBlocked } = options;
        const skip = (page - 1) * limit;

        const filter: Record<string, unknown> = {};
        if (role) filter.role = role;
        if (isBlocked !== undefined) filter.isBlocked = isBlocked;

        const [users, total] = await Promise.all([
            User.find(filter).skip(skip).limit(limit).sort({ createdAt: -1 }),
            User.countDocuments(filter)
        ]);

        return {
            users,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        };
    },

    async create(input: CreateUserInput): Promise<IUser> {
        const existingUser = await User.findOne({
            $or: [{ azureId: input.azureId }, { email: input.email.toLowerCase() }]
        });

        if (existingUser) {
            throw new ConflictError('User already exists');
        }

        const user = await User.create({
            ...input,
            email: input.email.toLowerCase(),
            role: input.role || UserRole.NORMAL
        });

        logger.info('User created', { userId: user._id, email: user.email });
        return user;
    },

    async updateRole(id: string, role: UserRole): Promise<IUser> {
        const user = await this.findById(id);

        if (!Object.values(UserRole).includes(role)) {
            throw new BadRequestError('Invalid role');
        }

        user.role = role;
        await user.save();

        logger.info('User role updated', { userId: user._id, newRole: role });
        return user;
    },

    async blockUser(id: string): Promise<IUser> {
        const user = await this.findById(id);

        if (user.role === UserRole.ADMIN) {
            throw new BadRequestError('Cannot block an admin user');
        }

        user.isBlocked = true;
        await user.save();

        logger.info('User blocked', { userId: user._id });
        return user;
    },

    async unblockUser(id: string): Promise<IUser> {
        const user = await this.findById(id);

        user.isBlocked = false;
        await user.save();

        logger.info('User unblocked', { userId: user._id });
        return user;
    },

    async deleteUser(id: string): Promise<void> {
        const user = await this.findById(id);

        if (user.role === UserRole.ADMIN) {
            throw new BadRequestError('Cannot delete an admin user');
        }

        await User.findByIdAndDelete(id);
        logger.info('User deleted', { userId: id });
    }
};
