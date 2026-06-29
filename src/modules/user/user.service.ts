import { userRepository } from './user.repository.provider';
import type { UserEntity } from './user.entity';
import { NotFoundError } from '../../shared/errors/AppError';
import { env } from '../../config/env';
import type { PaginatedResult } from '../../shared/repositories/types';

export const userService = {
  async getById(id: string): Promise<UserEntity> {
    const user = await userRepository.findById(id);
    if (!user) throw new NotFoundError('User');
    return user;
  },

  async updateProfile(id: string, data: { firstName?: string; lastName?: string }): Promise<UserEntity> {
    const user = await userRepository.updateById(id, data);
    if (!user) throw new NotFoundError('User');
    return user;
  },

  async updateAvatar(id: string, file: Express.Multer.File): Promise<UserEntity> {
    let avatarUrl: string | undefined;

    if (env.MODULE_STORAGE) {
      const { storageService } = await import('../storage/storage.service');
      avatarUrl = await storageService.uploadFile({
        key: `avatars/${id}-${Date.now()}`,
        body: file.buffer,
        contentType: file.mimetype,
      });
    }

    const user = await userRepository.updateById(id, { avatarUrl });
    if (!user) throw new NotFoundError('User');
    return user;
  },

  async registerFcmToken(userId: string, token: string): Promise<void> {
    await userRepository.addFcmToken(userId, token);
  },

  async removeFcmToken(userId: string, token: string): Promise<void> {
    await userRepository.removeFcmToken(userId, token);
  },

  async getAllUsers(page = 1, limit = 20): Promise<PaginatedResult<UserEntity>> {
    return userRepository.findMany({ page, limit });
  },
};
