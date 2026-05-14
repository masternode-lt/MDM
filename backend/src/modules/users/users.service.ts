import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { PlatformUser } from './entities/platform-user.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PasswordService } from '../auth/password.service';

const MAX_PASSWORD_HISTORY = 5;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(PlatformUser) private readonly platformUsers: Repository<PlatformUser>,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    private readonly passwords: PasswordService,
  ) {}

  // ===== Tenant-scoped operacijos =====

  async createTenantUser(slug: string, dto: CreateUserDto): Promise<User> {
    const tenant = await this.tenants.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);

    const existing = await this.users.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Vartotojas su tokiu el. paštu jau egzistuoja');

    this.passwords.validatePolicy(dto.password, { email: dto.email });
    const passwordHash = await this.passwords.hash(dto.password);

    const user = this.users.create({
      tenantId: tenant.id,
      email: dto.email,
      fullName: dto.fullName,
      role: dto.role,
      passwordHash,
      passwordHistory: [passwordHash],
      passwordChangedAt: new Date(),
      isActive: true,
    });
    return this.users.save(user);
  }

  async listTenantUsers(slug: string): Promise<User[]> {
    const tenant = await this.tenants.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);
    return this.users.find({ where: { tenantId: tenant.id } });
  }

  async updateTenantUser(slug: string, id: string, dto: UpdateUserDto): Promise<User> {
    const tenant = await this.tenants.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);

    const user = await this.users.findOne({ where: { id, tenantId: tenant.id } });
    if (!user) throw new NotFoundException('Vartotojas nerastas šiame tenant\'e');

    if (dto.password) {
      this.passwords.validatePolicy(dto.password, { email: user.email });
      const inHistory = await this.passwords.isInHistory(
        dto.password,
        user.passwordHistory ?? [],
      );
      if (inHistory) {
        throw new BadRequestException('Šis slaptažodis buvo neseniai naudotas (istorija 5)');
      }
      const newHash = await this.passwords.hash(dto.password);
      const history = [newHash, ...(user.passwordHistory ?? [])].slice(0, MAX_PASSWORD_HISTORY);
      user.passwordHash = newHash;
      user.passwordHistory = history;
      user.passwordChangedAt = new Date();
    }
    if (dto.fullName !== undefined) user.fullName = dto.fullName;
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.isActive !== undefined) user.isActive = dto.isActive;

    return this.users.save(user);
  }

  async deleteTenantUser(slug: string, id: string): Promise<void> {
    const tenant = await this.tenants.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);
    const res = await this.users.delete({ id, tenantId: tenant.id });
    if (!res.affected) throw new NotFoundException('Vartotojas nerastas');
  }

  /**
   * BUG-004: Atstato vartotojo MFA — išvalo TOTP secret'ą ir pažymi
   * `pendingActivation=true`, kad sekantis login'as priverstų MFA setup'ą.
   * Naudoja admin'as kai vartotojas pametė autentikatorių.
   */
  async disableMfa(slug: string, id: string): Promise<void> {
    const tenant = await this.tenants.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);

    const user = await this.users.findOne({ where: { id, tenantId: tenant.id } });
    if (!user) throw new NotFoundException('Vartotojas nerastas šiame tenant\'e');

    await this.users.update(
      { id, tenantId: tenant.id },
      { mfaSecret: null, mfaPendingActivation: true },
    );
  }

  // ===== Platform (SUPER_ADMIN) operacijos =====

  async listPlatformUsers(): Promise<PlatformUser[]> {
    return this.platformUsers.find();
  }

  async createPlatformUser(dto: CreateUserDto): Promise<PlatformUser> {
    const existing = await this.platformUsers.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('SUPER_ADMIN su tokiu el. paštu jau egzistuoja');
    this.passwords.validatePolicy(dto.password, { email: dto.email });
    const hash = await this.passwords.hash(dto.password);
    return this.platformUsers.save(
      this.platformUsers.create({
        email: dto.email,
        fullName: dto.fullName,
        role: 'SUPER_ADMIN',
        passwordHash: hash,
        passwordHistory: [hash],
        passwordChangedAt: new Date(),
        isActive: true,
      }),
    );
  }
}
