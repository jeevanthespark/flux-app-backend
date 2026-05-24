import { userService } from '../../src/services/userService';
import { User, UserRole } from '../../src/models';

describe('UserService', () => {
    describe('create', () => {
        it('should create a new user with default role', async () => {
            const input = {
                azureId: 'azure-123',
                email: 'test@example.com',
                displayName: 'Test User'
            };

            const user = await userService.create(input);

            expect(user).toBeDefined();
            expect(user.email).toBe(input.email.toLowerCase());
            expect(user.displayName).toBe(input.displayName);
            expect(user.role).toBe(UserRole.NORMAL);
            expect(user.isBlocked).toBe(false);
        });

        it('should create a user with specified role', async () => {
            const input = {
                azureId: 'azure-456',
                email: 'admin@example.com',
                displayName: 'Admin User',
                role: UserRole.ADMIN
            };

            const user = await userService.create(input);

            expect(user.role).toBe(UserRole.ADMIN);
        });

        it('should throw error for duplicate email', async () => {
            const input = {
                azureId: 'azure-789',
                email: 'duplicate@example.com',
                displayName: 'First User'
            };

            await userService.create(input);

            await expect(
                userService.create({ ...input, azureId: 'azure-different' })
            ).rejects.toThrow('User already exists');
        });

        it('should throw error for duplicate azureId', async () => {
            const input = {
                azureId: 'azure-duplicate',
                email: 'first@example.com',
                displayName: 'First User'
            };

            await userService.create(input);

            await expect(
                userService.create({ ...input, email: 'second@example.com' })
            ).rejects.toThrow('User already exists');
        });
    });

    describe('findById', () => {
        it('should find user by ID', async () => {
            const created = await userService.create({
                azureId: 'azure-find',
                email: 'find@example.com',
                displayName: 'Find User'
            });

            const found = await userService.findById(created._id.toString());

            expect(found._id.toString()).toBe(created._id.toString());
        });

        it('should throw error for invalid ID', async () => {
            await expect(userService.findById('invalid-id')).rejects.toThrow('Invalid user ID');
        });

        it('should throw error for non-existent user', async () => {
            const fakeId = '507f1f77bcf86cd799439011';
            await expect(userService.findById(fakeId)).rejects.toThrow('User not found');
        });
    });

    describe('findAll', () => {
        beforeEach(async () => {
            await User.create([
                { azureId: 'a1', email: 'user1@test.com', displayName: 'User 1', role: UserRole.NORMAL },
                { azureId: 'a2', email: 'user2@test.com', displayName: 'User 2', role: UserRole.PREMIUM },
                { azureId: 'a3', email: 'user3@test.com', displayName: 'User 3', role: UserRole.ADMIN },
                { azureId: 'a4', email: 'blocked@test.com', displayName: 'Blocked', role: UserRole.NORMAL, isBlocked: true }
            ]);
        });

        it('should return all users with pagination', async () => {
            const result = await userService.findAll({ page: 1, limit: 2 });

            expect(result.users).toHaveLength(2);
            expect(result.total).toBe(4);
            expect(result.totalPages).toBe(2);
        });

        it('should filter by role', async () => {
            const result = await userService.findAll({ role: UserRole.PREMIUM });

            expect(result.users).toHaveLength(1);
            expect(result.users[0].role).toBe(UserRole.PREMIUM);
        });

        it('should filter by blocked status', async () => {
            const result = await userService.findAll({ isBlocked: true });

            expect(result.users).toHaveLength(1);
            expect(result.users[0].isBlocked).toBe(true);
        });
    });

    describe('updateRole', () => {
        it('should update user role', async () => {
            const user = await userService.create({
                azureId: 'azure-role',
                email: 'role@example.com',
                displayName: 'Role User'
            });

            const updated = await userService.updateRole(user._id.toString(), UserRole.PREMIUM);

            expect(updated.role).toBe(UserRole.PREMIUM);
        });

        it('should throw error for invalid role', async () => {
            const user = await userService.create({
                azureId: 'azure-invalid-role',
                email: 'invalid-role@example.com',
                displayName: 'Invalid Role'
            });

            await expect(
                userService.updateRole(user._id.toString(), 'invalid' as UserRole)
            ).rejects.toThrow('Invalid role');
        });
    });

    describe('blockUser', () => {
        it('should block a user', async () => {
            const user = await userService.create({
                azureId: 'azure-block',
                email: 'block@example.com',
                displayName: 'Block User'
            });

            const blocked = await userService.blockUser(user._id.toString());

            expect(blocked.isBlocked).toBe(true);
        });

        it('should not allow blocking an admin', async () => {
            const admin = await userService.create({
                azureId: 'azure-admin-block',
                email: 'admin-block@example.com',
                displayName: 'Admin',
                role: UserRole.ADMIN
            });

            await expect(userService.blockUser(admin._id.toString())).rejects.toThrow('Cannot block an admin user');
        });
    });

    describe('unblockUser', () => {
        it('should unblock a user', async () => {
            const user = await User.create({
                azureId: 'azure-unblock',
                email: 'unblock@example.com',
                displayName: 'Unblock User',
                isBlocked: true
            });

            const unblocked = await userService.unblockUser(user._id.toString());

            expect(unblocked.isBlocked).toBe(false);
        });
    });
});
