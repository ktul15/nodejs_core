import { userRepository } from '../user/user.repository.provider';
import { paymentRepository } from '../payments/payment.repository.provider';
import { NotFoundError } from '../../shared/errors/AppError';
import { Role } from '../rbac/roles.config';
import type { PaginatedResult } from '../../shared/repositories/types';
import type { UserEntity } from '../user/user.entity';

export const adminService = {
  async getDashboardStats() {
    const [totalUsers, activeUsers, totalPayments] = await Promise.all([
      userRepository.countAll(),
      userRepository.countActive(),
      paymentRepository.countByStatus('succeeded'),
    ]);
    return { totalUsers, activeUsers, totalPayments };
  },

  async getAllUsers(
    page = 1,
    limit = 20,
    search?: string
  ): Promise<PaginatedResult<UserEntity>> {
    return userRepository.findMany({ page, limit, search });
  },

  async updateUserRole(userId: string, role: Role): Promise<UserEntity> {
    const user = await userRepository.updateRole(userId, role);
    if (!user) throw new NotFoundError('User');
    return user;
  },

  async toggleUserActive(userId: string): Promise<UserEntity> {
    const user = await userRepository.toggleActive(userId);
    if (!user) throw new NotFoundError('User');
    return user;
  },
};
