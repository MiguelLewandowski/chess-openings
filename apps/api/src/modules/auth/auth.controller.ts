import { Controller, Post, Patch, Get, Body, HttpCode, HttpStatus, UseGuards, Request } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { AuthService } from './auth.service'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import { AuthResponseDto, UserDto } from './dto/auth-response.dto'
import { UpdateProfileDto } from './dto/update-profile.dto'
import { JwtAuthGuard } from './jwt-auth.guard'
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

// On register and login the token, when present, is the guest session the form was sent from.
interface MaybeAuthenticatedRequest extends Request {
  user: { userId: string } | null
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Credential endpoints are the brute-force surface: 5 attempts per minute per IP.
  @Post('register')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Register a new student account',
    description: 'Sent with a guest token, the guest account becomes this account and keeps its progress.',
  })
  @ApiResponse({ status: 201, description: 'Returns a JWT token and the created user.', type: AuthResponseDto })
  @ApiResponse({ status: 409, description: 'Email already in use.' })
  register(@Body() dto: RegisterDto, @Request() req: MaybeAuthenticatedRequest) {
    return this.authService.register(dto, req.user?.userId)
  }

  @Post('login')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Authenticate and get a JWT token',
    description: "Sent with a guest token, the guest's progress is merged into the account and the guest deleted.",
  })
  @ApiResponse({ status: 200, description: 'Returns a JWT token and the user.', type: AuthResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid credentials.' })
  login(@Body() dto: LoginDto, @Request() req: MaybeAuthenticatedRequest) {
    return this.authService.login(dto, req.user?.userId)
  }

  // Each call writes a User row, so it gets the same tight limit as register.
  @Post('guest')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Create a throwaway guest student account and sign it in' })
  @ApiResponse({ status: 201, description: 'Returns a JWT token and the guest user.', type: AuthResponseDto })
  @ApiResponse({ status: 429, description: 'Too many guest accounts from this address.' })
  guest() {
    return this.authService.createGuest()
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the authenticated user with fresh stats (xp, streak)' })
  @ApiResponse({ status: 200, description: 'Current user.', type: UserDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  me(@Request() req: AuthenticatedRequest) {
    return this.authService.findById(req.user.userId)
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update the authenticated user profile (e.g. style archetype)' })
  @ApiResponse({ status: 200, description: 'Updated user.', type: UserDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  updateProfile(@Body() dto: UpdateProfileDto, @Request() req: AuthenticatedRequest) {
    return this.authService.updateProfile(req.user.userId, dto.styleArchetype)
  }
}
