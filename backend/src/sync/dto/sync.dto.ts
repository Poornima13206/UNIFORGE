import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class StartLeetCodeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'LeetCode username may only contain letters, numbers, underscores, and hyphens',
  })
  username!: string;
}
