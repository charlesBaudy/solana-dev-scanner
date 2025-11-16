/**
 * Native Solana Token Authority Finder (V3 - Umi Framework)
 *
 * This script finds the "dev" wallets (Mint and Update authorities)
 * using the new V3 Metaplex (Umi) libraries.
 *
 * Requirements:
 * 1. Node.js v18 or newer.
 * 2. Required libraries:
 * npm install @solana/web3.js @solana/spl-token
 * npm install @metaplex-foundation/umi @metaplex-foundation/umi-bundle-defaults @metaplex-foundation/mpl-token-metadata
 *
 * How to Use:
 * 1. Save this file as `find_dev_native_v3.ts`.
 * 2. Run from your terminal:
 * ts-node find_dev_native_v3.ts [TOKEN_MINT_ADDRESS]
 */

import {
  Connection,
  PublicKey,
  clusterApiUrl,
} from '@solana/web3.js';
import { getMint } from '@solana/spl-token';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import {
  fetchMetadataFromSeeds,
  mplTokenMetadata,
} from '@metaplex-foundation/mpl-token-metadata';
import { isSome, publicKey } from '@metaplex-foundation/umi';

// --- Configuration ---
const RPC_URL = clusterApiUrl('mainnet-beta');
const DEFAULT_MINT_ADDRESS: string =
  '6MBgtK4bnmrawFnvFLyGCfdgrgN6T4Cvyqk19PNbpump';
// --- End of Configuration ---

/**
 * Finds the mint and update authorities for a token.
 * @param {string} mintAddress - The mint address of the Solana token.
 */
async function findTokenAuthorities(mintAddress: string) {
  console.log(`Connecting to ${RPC_URL}...`);
  const connection = new Connection(RPC_URL);
  const umi = createUmi(RPC_URL).use(mplTokenMetadata());

  let mintPubkey: PublicKey;

  try {
    mintPubkey = new PublicKey(mintAddress);
  } catch (error: any) {
    console.error(`Invalid mint address: ${error.message}`);
    return;
  }

  console.log(`Finding authorities for ${mintAddress}...\n`);

  try {
    // --- Step 1: Get the Mint Authority (from Mint Account) ---
    // (This part is the same as before, using spl-token)
    console.log('[Step 1/2] Fetching Mint Account (spl-token)...');
    const mintInfo = await getMint(connection, mintPubkey);

    const mintAuthority = mintInfo.mintAuthority
      ? mintInfo.mintAuthority.toBase58()
      : null;

    // --- Step 2: Get the Update Authority (from Metadata Account) ---
    console.log('[Step 2/2] Fetching Metadata Account (Umi)...');

    // Use Umi to fetch and parse the metadata
    const metadata = await fetchMetadataFromSeeds(umi, {
      mint: publicKey(mintAddress),
    });
    
    const tokenName = metadata.name;
    const tokenSymbol = metadata.symbol;
    

    if(!isSome(metadata.creators)) {
        console.error("token creator not found");
        return;
    }

    const creator = metadata.creators.value.at(0);
    

    // --- Display Results ---
    console.log('\n--- ✅ Token Authorities Found! (Native / Umi) ---');
    console.log(`  Token: ${tokenName} (${tokenSymbol})`);
    console.log(`  Mint Address: ${mintAddress}`);
    console.log('----------------------------------------------------');
    console.log(
      `  👤 Creator : ${creator?.address}`
    );
    console.log(
      `  🔒 Mint Authority (Controls Supply): ${
        mintAuthority || 'None (Renounced)'
      }`
    );
    console.log('----------------------------------------------------');

    if (mintAuthority === null) {
      console.log(
        '  Note: Mint Authority is "null". The supply is fixed.'
      );
    }
  } catch (error: any) {
    console.error(
      '\nAn error occurred during the script execution:',
      error.message
    );
  }
}

// --- Script Execution ---
async function main() {
  const mintToQuery: string = process.argv[2] || DEFAULT_MINT_ADDRESS;

  if (!mintToQuery) {
    console.error('Please provide a token mint address.');
    console.log('Usage: ts-node find_dev_native_v3.ts [TOKEN_MINT_ADDRESS]');
    return;
  }

  await findTokenAuthorities(mintToQuery);
}

main();