import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';

@Module({
  imports: [UsersModule],
  controllers: [AdminUsersController],
  providers: [AdminPolicy, AdminUsersService],
})
export class AdminModule {}
