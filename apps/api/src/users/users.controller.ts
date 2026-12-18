import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { UsersService } from './users.service.js';

@Public()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** Hồ sơ công khai, ai cũng xem được (C2) */
  @Get(':id')
  profile(@Param('id', new ParseUUIDPipe({ version: '7' })) id: string) {
    return this.usersService.getPublicProfile(id);
  }
}
