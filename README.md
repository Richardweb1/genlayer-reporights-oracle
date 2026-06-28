# GenLayer RepoRights Oracle

A Bradbury Intelligent Contract that fetches live repository license text and
classifies it as PERMISSIVE, COPYLEFT, OTHER, or UNCLEAR. Validators fetch the
same public text and independently repeat the AI judgment before state changes.

## Deployment

- Network: GenLayer Bradbury Testnet (chain ID 4221)
- RPC: https://rpc-bradbury.genlayer.com
- Explorer: https://explorer-bradbury.genlayer.com
- Contract address: [`0x9606A7640f93E1Df3169D6f90965aB9ED926892A`](https://explorer-bradbury.genlayer.com/address/0x9606A7640f93E1Df3169D6f90965aB9ED926892A)
- Deployment transaction: [`0xe82059229355617f15f1734b786333ffab7f7cca5f9ea9d08a769be0f8ca806d`](https://explorer-bradbury.genlayer.com/tx/0xe82059229355617f15f1734b786333ffab7f7cca5f9ea9d08a769be0f8ca806d) (`FINALIZED`, `AGREE`, `FINISHED_WITH_RETURN`)
- Successful CONTRACT_CALL: [`0xbe049b7c51f11de3c43bd85b368a577b66d2ab95d0d8aa3dedc10584d3317f4e`](https://explorer-bradbury.genlayer.com/tx/0xbe049b7c51f11de3c43bd85b368a577b66d2ab95d0d8aa3dedc10584d3317f4e) (`FINALIZED`, `AGREE`, `FINISHED_WITH_RETURN`)
- GitHub: https://github.com/Richardweb1/genlayer-reporights-oracle
- Live app: https://genlayer-reporights-oracle.vercel.app/

The project is not considered verified until a real contract call reaches
ACCEPTED with result AGREE and then FINALIZED without an execution revert.
This project completed that lifecycle and stored `PERMISSIVE`, detected license
`MIT`, and `scan_count` equal to `1` in finalized contract state.

## Architecture

- `repo_rights_contract.py`: Intelligent Contract with typed class-level storage
- `src/pages/home.tsx`: GenLayerJS reads, writes, and lifecycle monitoring
- `src/lib/wagmi.ts`: Bradbury wallet configuration

All `gl.nondet.web.get` and LLM calls run inside the leader and validator
functions passed to `gl.vm.run_nondet_unsafe`. The validator repeats the live
fetch and AI classification. Contract code does not simulate validators.
