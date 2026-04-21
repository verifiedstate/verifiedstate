# Contributing to VerifiedState

Thanks for your interest in contributing to VerifiedState. This document covers the process for contributing to this repository.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/<your-username>/verifiedstate.git`
3. Install dependencies: `npm install`
4. Create a branch: `git checkout -b your-feature`

## Development

This is a monorepo using npm workspaces. Packages live in `packages/`.

```bash
# Install all dependencies
npm install

# Build a specific package
cd packages/sdk && npm run build

# Run tests
cd tests && bash phase1-1-retracted-filter.sh
```

## Pull Requests

- Keep PRs focused on a single change
- Include tests for new functionality
- Update documentation if you change public APIs
- Follow existing code style and conventions
- All PRs require review before merging

## Commit Messages

Use clear, descriptive commit messages. Prefer the format:

```
<type>: <description>

<optional body>
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`

## Reporting Issues

Open a GitHub issue with:

- Clear description of the problem
- Steps to reproduce
- Expected vs actual behavior
- Version information

For security vulnerabilities, see [SECURITY.md](SECURITY.md) instead.

## Code of Conduct

Be respectful and constructive. We want this to be a welcoming project for everyone.

## Contributor License Agreement

By submitting a pull request, you agree that your contributions are licensed under the [Apache 2.0 License](LICENSE), the same license that covers this project.

## Questions?

Open a discussion on GitHub or reach out to the maintainers.
