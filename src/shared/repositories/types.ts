export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface FindManyOptions {
  page?: number;
  limit?: number;
  search?: string;
}
