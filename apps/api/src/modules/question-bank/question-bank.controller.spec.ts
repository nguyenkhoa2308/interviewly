import {
    type CanActivate,
    type ExecutionContext,
    type INestApplication,
    UnauthorizedException,
    ValidationPipe,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { jest } from '@jest/globals';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ResponseInterceptor } from '../../common/interceptors/response.interceptor';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { QuestionBankController } from './question-bank.controller';
import { QuestionBankService } from './question-bank.service';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const QUESTION_ID = '00000000-0000-4000-8000-000000000003';

describe('QuestionBankController', () => {
    const page = {
        items: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
    };
    const service = {
        list: jest.fn<QuestionBankService['list']>(),
        detail: jest.fn<QuestionBankService['detail']>(),
        bookmark: jest.fn<QuestionBankService['bookmark']>(),
        unbookmark: jest.fn<QuestionBankService['unbookmark']>(),
        listBookmarks: jest.fn<QuestionBankService['listBookmarks']>(),
        summary: jest.fn<QuestionBankService['summary']>(),
        filterOptions: jest.fn<QuestionBankService['filterOptions']>(),
        random: jest.fn<QuestionBankService['random']>(),
    };
    const authGuard: CanActivate = {
        canActivate: jest.fn((context: ExecutionContext) => {
            context.switchToHttp().getRequest().user = {
                id: USER_ID,
                email: 'question@example.com',
                role: 'USER',
            };
            return true;
        }),
    };
    let app: INestApplication<App>;

    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            controllers: [QuestionBankController],
            providers: [{ provide: QuestionBankService, useValue: service }],
        })
            .overrideGuard(JwtAuthGuard)
            .useValue(authGuard)
            .compile();

        app = moduleFixture.createNestApplication();
        app.setGlobalPrefix('api/v1');
        app.useGlobalPipes(
            new ValidationPipe({
                transform: true,
                whitelist: true,
                forbidNonWhitelisted: true,
            }),
        );
        app.useGlobalInterceptors(new ResponseInterceptor());
        await app.init();
    });

    beforeEach(() => {
        jest.clearAllMocks();
        (authGuard.canActivate as jest.Mock).mockImplementation(
            (context: ExecutionContext) => {
                context.switchToHttp().getRequest().user = {
                    id: USER_ID,
                    email: 'question@example.com',
                    role: 'USER',
                };
                return true;
            },
        );
        service.list.mockResolvedValue(page);
        service.listBookmarks.mockResolvedValue(page);
        service.detail.mockResolvedValue({} as never);
        service.bookmark.mockResolvedValue({} as never);
        service.unbookmark.mockResolvedValue({
            questionId: QUESTION_ID,
            bookmarked: false,
        });
        service.filterOptions.mockResolvedValue({
            technologies: [],
            topics: [],
            targetRoles: [],
        });
    });

    afterAll(async () => {
        await app.close();
    });

    it('returns the global envelope and passes validated catalog filters', async () => {
        await request(app.getHttpServer())
            .get(
                '/api/v1/questions?search=event&category=TECHNICAL&difficulty=MEDIUM&page=2&limit=5&sort=TOPIC_ASC&technologies=react.core,database.postgresql&experienceLevels=JUNIOR,SENIOR',
            )
            .expect(200)
            .expect({ success: true, data: page });

        expect(service.list).toHaveBeenCalledWith(
            USER_ID,
            expect.objectContaining({
                search: 'event',
                category: 'TECHNICAL',
                difficulty: 'MEDIUM',
                page: 2,
                limit: 5,
                sort: 'TOPIC_ASC',
                technologies: ['react.core', 'database.postgresql'],
                experienceLevels: ['JUNIOR', 'SENIOR'],
            }),
        );
    });

    it('routes detail and bookmark operations with authenticated ownership only', async () => {
        await request(app.getHttpServer())
            .get(`/api/v1/questions/${QUESTION_ID}`)
            .expect(200);
        await request(app.getHttpServer())
            .post(`/api/v1/questions/${QUESTION_ID}/bookmark`)
            .send({})
            .expect(201);
        await request(app.getHttpServer())
            .delete(`/api/v1/questions/${QUESTION_ID}/bookmark`)
            .expect(200);
        await request(app.getHttpServer())
            .get('/api/v1/questions/bookmarks')
            .expect(200);

        expect(service.detail).toHaveBeenCalledWith(USER_ID, QUESTION_ID);
        expect(service.bookmark).toHaveBeenCalledWith(USER_ID, QUESTION_ID);
        expect(service.unbookmark).toHaveBeenCalledWith(USER_ID, QUESTION_ID);
        expect(service.listBookmarks).toHaveBeenCalledWith(
            USER_ID,
            expect.any(Object),
        );
    });

    it('rejects invalid IDs, filters, pagination and arbitrary ownership input', async () => {
        await request(app.getHttpServer())
            .get('/api/v1/questions/not-a-uuid')
            .expect(400);
        await request(app.getHttpServer())
            .get('/api/v1/questions?difficulty=ADAPTIVE')
            .expect(400);
        await request(app.getHttpServer())
            .get('/api/v1/questions?page=0&limit=51')
            .expect(400);
        await request(app.getHttpServer())
            .get('/api/v1/questions?bookmarked=maybe')
            .expect(400);
        await request(app.getHttpServer())
            .get(`/api/v1/questions?userId=${USER_ID}`)
            .expect(400);
        await request(app.getHttpServer())
            .post(`/api/v1/questions/${QUESTION_ID}/bookmark`)
            .send({ userId: USER_ID })
            .expect(400);
    });

    it('rejects unauthenticated requests', async () => {
        (authGuard.canActivate as jest.Mock).mockImplementation(() => {
            throw new UnauthorizedException();
        });

        await request(app.getHttpServer()).get('/api/v1/questions').expect(401);
        await request(app.getHttpServer())
            .get(`/api/v1/questions/${QUESTION_ID}`)
            .expect(401);
        await request(app.getHttpServer())
            .get('/api/v1/questions/bookmarks')
            .expect(401);
        await request(app.getHttpServer())
            .post(`/api/v1/questions/${QUESTION_ID}/bookmark`)
            .send({})
            .expect(401);

        expect(service.list).not.toHaveBeenCalled();
        expect(service.listBookmarks).not.toHaveBeenCalled();
        expect(service.bookmark).not.toHaveBeenCalled();
    });
});
