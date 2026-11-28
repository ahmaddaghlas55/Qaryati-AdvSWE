import { ForbiddenError, ValidationError } from '../../shared/errors/app-error';
import { FixedClock } from '../../shared/time/clock';
import type {
  CreatedSource,
  SourceCreationContext,
  SourceCreationInput,
  SourceCreationRepository,
} from './sources.repository';
import { SourceCreationService } from './sources.creation.service';

class FakeSourceCreationRepository implements SourceCreationRepository {
  created: CreatedSource | null = null;
  actorId: string | null = null;
  context: SourceCreationContext | null = null;

  async createSource(
    input: SourceCreationInput,
    actorId: string,
    context: SourceCreationContext,
  ): Promise<CreatedSource> {
    this.actorId = actorId;
    this.context = context;
    this.created = {
      ...input,
      id: '90',
      createdBy: actorId,
      createdAt: context.occurredAt.toISOString(),
    };
    return this.created;
  }
}

const contributor = { userId: '4', role: 'contributor' as const };
const fixedClock = new FixedClock(new Date('2026-11-28T10:00:00.000Z'));

describe('SourceCreationService', () => {
  let repository: FakeSourceCreationRepository;
  let service: SourceCreationService;

  beforeEach(() => {
    repository = new FakeSourceCreationRepository();
    service = new SourceCreationService(repository, undefined, fixedClock);
  });

  it('creates valid source metadata immediately with audit context', async () => {
    const source = await service.create({
      title: 'Census of Palestine',
      author: 'Research team',
      publisher: 'Archive',
      url: 'https://example.org/census',
      publicationYear: 2020,
      type: 'census',
    }, contributor, 'req-source');

    expect(source).toEqual({
      id: '90',
      title: 'Census of Palestine',
      author: 'Research team',
      publisher: 'Archive',
      url: 'https://example.org/census',
      publicationYear: 2020,
      type: 'census',
      createdBy: '4',
      createdAt: fixedClock.now().toISOString(),
    });
    expect(repository.actorId).toBe('4');
    expect(repository.context?.requestId).toBe('req-source');
    expect(repository.context?.occurredAt).toEqual(fixedClock.now());
    expect('status' in source).toBeFalse();
  });

  it('rejects invalid bibliographic metadata without persisting it', async () => {
    await expectAsync(
      service.create({
        title: ' ',
        url: 'javascript:alert(1)',
        type: 'memo',
      }, contributor, 'req-invalid'),
    ).toBeRejectedWithError(ValidationError);
    expect(repository.created).toBeNull();
  });

  it('rejects future publication years', async () => {
    await expectAsync(
      service.create({
        title: 'Future source',
        type: 'book',
        publicationYear: 2027,
      }, contributor, 'req-future'),
    ).toBeRejectedWithError('Source publication year cannot be in the future');
    expect(repository.created).toBeNull();
  });

  it('requires an authenticated actor to create source metadata', async () => {
    await expectAsync(
      service.create({
        title: 'Public source',
        type: 'book',
      }, { userId: '', role: 'contributor' }, 'req-public'),
    ).toBeRejectedWithError(ForbiddenError);
    expect(repository.created).toBeNull();
  });
});
