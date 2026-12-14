import { MODULE_METADATA } from '@nestjs/common/constants';
import { QuestionCatalogImportCliModule } from './question-catalog-import-cli.module';

describe('QuestionCatalogImportCliModule', () => {
    it('does not bootstrap the application or background-worker modules', () => {
        const imports = Reflect.getMetadata(
            MODULE_METADATA.IMPORTS,
            QuestionCatalogImportCliModule,
        ) as Array<{ name?: string }>;
        const importNames = imports.map((item) => item.name);

        expect(importNames).not.toEqual(
            expect.arrayContaining([
                'AppModule',
                'CvModule',
                'CvJdMatchModule',
                'InterviewModule',
            ]),
        );
        expect(importNames).toContain('PrismaModule');
    });
});
