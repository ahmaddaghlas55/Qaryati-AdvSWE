
export interface SourceSummary {
  id: number;
  title: string;
  type: string;
  publicationYear: number | null;
  author: string | null;
  updatedAt: string;
}

export interface SourceDetail extends SourceSummary {
  publisher: string | null;
  url: string | null;
}

export interface FindSourcesPageArgs {
  type?: string;
  publicationYear?: number;
  skip: number;
  take: number;
}

export interface SourcesRepository {
  findPage(args: FindSourcesPageArgs): Promise<{
    items: SourceSummary[];
    totalItems: number;
  }>;

  findById(id: number): Promise<SourceDetail | null>;
}

export type SourceType = 'book' | 'census' | 'article' | 'archive' | 'website' | 'oral_history';

export interface SourceCreationInput {
  title: string;
  author: string | null;
  publisher: string | null;
  url: string | null;
  publicationYear: number | null;
  type: SourceType;
}

export interface CreatedSource extends SourceCreationInput {
  id: string;
  createdBy: string;
  createdAt: string;
}

export interface SourceCreationContext {
  requestId: string;
  occurredAt: Date;
}

export interface SourceCreationRepository {
  createSource(
    input: SourceCreationInput,
    actorId: string,
    context: SourceCreationContext,
  ): Promise<CreatedSource>;
}
