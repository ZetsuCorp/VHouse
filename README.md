 # VHOUSE
### A Journey of Creation

**A Zetsu Reality — From The Zetsumetsu Corporation**

**Build:** 0.2.0-draft2  
**Status:** Active Development  
**Creator:** Artworqq Kevin Suber

## Overview

VHouse is an NFT development platform that combines interactive gaming experiences with real blockchain services.

Players create and own VCards and Dragon Egg NFTs, purchase development services, explore VCard Town, and collect separate gameplay rewards.

The game consists of three main environments:

- **VHouse:** Character management, inventory, NFT creation, and statistics.
- **Journey:** Missions, encounters, progression, and rewards.
- **Shop:** Items, boosts, services, and resource trading.

The long-term objective is to collect five Totem Pages and assemble a Book, a digital NFT binder.

## NFT Development Services

VHouse provides development services, not betting or staking. Players purchase services that allocate SOL directly to their NFTs according to the selected service's payment distribution.

- **NFT development:** The allocated SOL is deposited into the selected NFT's mint account independently of gameplay outcomes.
- **VHouse Development / Service:** Supports platform development and service operations.
- **VHouse Bank:** Supports the player reward ecosystem.
- **Gameplay rewards:** Separate from NFT development payments and subject to gameplay results and applicable reward rules.
- **Market value:** The USD value of accumulated SOL fluctuates with the market, including outside gameplay. Financial returns are not guaranteed.

Players can continue developing their NFTs or reclaim eligible recoverable SOL through Burn & Reclaim, subject to applicable fees. Blockchain network fees and account rent are separate where applicable.

## Account Access & Privacy

VHouse supports Discord, Email and Zetsu Auth authentication. Phantom is used for player-authorized blockchain transactions and wallet ownership verification.

The new-player tutorial and How 2 Quick Overview introduce the service model and explain the distinction between NFT development and gameplay rewards.

The [VHouse Privacy Policy](./privacy.html) describes account information, public blockchain records, NFT artwork and metadata, third-party services, browser storage, security, retention and privacy rights. Public blockchain transactions and distributed NFT metadata may remain accessible after account deletion or NFT burning.

## VHouse Rules

VHouse operates through three fundamental checks:

- **EX — Existence:** Does the asset or data exist?
- **OWN — Ownership:** Who owns it?
- **USE — Usage:** Is it available for use?

These rules govern player interactions across VHouse, Supabase, Solana, and connected wallets.

**DATA + HOUSE RULES = GAME FUNCTIONALITY**

## VCards

VCards are customizable virtual characters connected to game records and blockchain assets.

Each VCard includes a character identity, artwork, team, description, statistics, and progression data.

Players choose between three teams:

- **STONE**
- **WIND**
- **BLADE**

Characters begin at Level 1 with 100 ATK and 100 DEF. The progression system supports development through Level 10.

## VCard Creation Unit

The VCard Creation Unit manages the lifecycle of VCard NFTs.

**MINT**

Create and mint a Solana Token-2022 VCard with custom artwork, metadata, and a unique blockchain identity.

Features include image cropping, PNG generation, IPFS storage, wallet authorization, and transaction verification.

New VCards use Token-2022 extensions including NonTransferable, MetadataPointer, and MintCloseAuthority.

**LOAD**

Load existing NFTs, retrieve their metadata, and verify wallet ownership.

Supports Token-2022 NFTs and Metaplex Core ownership verification.

**UPDATE**

Modify a VCard's name, description, team, or artwork while preserving its NFT identity.

**CUSTOMIZE**

Apply visual effects, including GLOW, HOLO, and EMBER.

**BURN**

Burn an eligible VCard NFT, close its associated token and mint accounts, and reclaim their recoverable SOL through a signed Solana transaction.

## VCard Growth & Payments

VHouse connects character customization with blockchain value accumulation.

Paid UPDATE and CUSTOMIZE transactions distribute SOL between VHouse and the NFT's mint account.

The NFT's SOL balance can increase as the character develops.

Completed transactions are verified against Solana, and VHouse records the associated Updates and Customizations.

The VCard Creation Unit handles transactions while Supabase maintains the character's internal records.

## VCard Billboard

The Billboard combines blockchain information and VHouse character data.

It displays:

- NFT artwork, identity, and metadata.
- Wallet ownership and mint information.
- Current and original SOL balances.
- Recoverable SOL.
- Updates and Customizations.
- Character statistics and effects.
- Recorded SOL balance history.
- Growth percentages and transaction activity.

Growth is measured against the VCard's original mint-account balance.

Blockchain data and internal VHouse data remain independently tracked while being presented together.

## VCard Closet & Inventory

The VCard Closet allows players to browse their registered characters.

VHouse also provides an inventory interface for items, resources, and player information.

Character records are stored through Supabase, while broader inventory features remain in development.

## Journey

Develop your VCard while exploring VCard Town. Journey combines on-chain NFT development with ten stages of timed gameplay, resource collection, and player rewards.

### Develop Your VCard

Each paid Journey divides the total Stage price into three equal portions through one Phantom transaction:

- **VCard:** SOL is deposited directly into the selected NFT's mint account.
- **VHouse Bank:** SOL contributes to the player reward treasury.
- **VHouse Service:** SOL pays for the gameplay service.

The VCard receives its deposit before the Journey begins, regardless of the outcome of its encounters. Higher Stages contribute more SOL to the NFT's development.

### Stage Pricing

| Stage | Total price | VCard deposit | VHouse Bank | Service |
| --- | ---: | ---: | ---: | ---: |
| 1 | $0.65 | $0.2167 | $0.2167 | $0.2167 |
| 2 | $0.65 | $0.2167 | $0.2167 | $0.2167 |
| 3 | $0.75 | $0.2500 | $0.2500 | $0.2500 |
| 4 | $0.95 | $0.3167 | $0.3167 | $0.3167 |
| 5 | $1.05 | $0.3500 | $0.3500 | $0.3500 |
| 6 | $1.15 | $0.3833 | $0.3833 | $0.3833 |
| 7 | $1.25 | $0.4167 | $0.4167 | $0.4167 |
| 8 | $1.25 | $0.4167 | $0.4167 | $0.4167 |
| 9 | $1.45 | $0.4833 | $0.4833 | $0.4833 |
| 10 | $1.50 | $0.5000 | $0.5000 | $0.5000 |

All payments are made in SOL. USD amounts are approximate; any lamport rounding remainder goes to the VCard, following the Egg Breeder payment model. Solana network fees are separate.

### How to Journey

1. Select an available VCard and choose a Stage.
2. Select any available inventory items you wish to use.
3. Select **DEVELOP VCARD & START JOURNEY** and approve the three-way transaction through Phantom.
4. Once the transaction is verified, the VCard begins its timed Journey.
5. Complete the Journey's HUNT and FIGHT encounters, including the Totem Boss at Stage 10.
6. Review the results and confirm the receipt to collect earned rewards.

Stage Tickets continue to provide a Journey entry without a paid transaction.

### Journey Rewards

Journey rewards include VCard Cash, Scraps, $AWT, and SOL. Available rewards depend on the Stage and successful encounters.

At Stage 10, the $1.50 development service allocates approximately $0.50 to each destination. The eleven encounters offer up to $1.25 in Scraps and crypto rewards, plus 300 VCard Cash.

The SOL deposited into the VCard is independent of these gameplay rewards. Players can view their NFT's on-chain balance through the VCard Billboard.

VHouse verifies paid Journey transactions against Solana. Supabase records the payment, mission progress, encounter results, and reward activity.

## Tower Raid

Tower Raid is a VCard development service accompanied by automated boss battles. Choose an available VCard and one of six SOL payment amounts. One Phantom transaction distributes 70% to the NFT mint account, 20% to the service wallet and 10% to VHouse Bank. The NFT deposit is independent of battle results.

| Entry | VCard development | Service | VHouse Bank | Max gameplay rewards | Combined value* |
| ---: | ---: | ---: | ---: | ---: | ---: |
| $3.00 | $2.10 | $0.60 | $0.30 | $2.50 | $4.60 |
| $5.00 | $3.50 | $1.00 | $0.50 | $2.50 | $6.00 |
| $10.00 | $7.00 | $2.00 | $1.00 | $2.50 | $9.50 |
| $15.00 | $10.50 | $3.00 | $1.50 | $2.50 | $13.00 |
| $20.00 | $14.00 | $4.00 | $2.00 | $2.50 | $16.50 |
| $25.00 | $17.50 | $5.00 | $2.50 | $2.50 | $20.00 |

*Combined NFT deposit and maximum gameplay rewards, not profit or guaranteed returns. Prices are approximate USD equivalents; Solana network fees are separate. Integer lamport rounding remainder goes to the VCard.

### Raid gameplay

Select a VCard, choose the development amount and approve the three-way payment. VHouse verifies ownership and the transaction before starting the Raid. The selected VCard enters up to ten Zetsu Counter Blitz encounters. Each victory earns a $0.10–$0.25 crypto bag in SOL or $AWT and damages the Raid Egg. Ten wins can yield up to $2.50. Payment size does not affect difficulty or rewards. The first account-level retry is free; subsequent retries cost $0.50. Confirm the results receipt to collect earned rewards and review the NFT deposit and transaction link.

The Raid Egg remains a combat objective. New Egg staking and payout multipliers are retired; historical settlements remain available.

## Shop

The VHouse Shop contains three sections:

- **Mission Boosts:** Items that influence Journey performance.
- **Journey Service:** Services that assist player missions.
- **Trade Scraps:** Resource exchange and trading.

The current Shop demonstrates these functions while persistent transactions and inventory integration remain in development.

## Egg Breeder

The Dragon Egg Breeder, accessible from the Shop, develops the player's selected Egg NFT through WARM, MAX WARM, FEED and repeatable Nest skill purchases in the Stone, Wind and Blade trees.

Every development payment sends 70% directly to the Egg's NFT mint account, 20% to VHouse Development and 10% to VHouse Bank. Higher payments add more SOL to the Egg while supporting platform development and the reward ecosystem. The allocation is fixed at every level; lamport rounding remainder goes to the Egg.

| Action | Price | Egg NFT | VHouse Development | Bank |
| --- | ---: | ---: | ---: | ---: |
| WARM | $0.75 | $0.525 | $0.15 | $0.075 |
| MAX WARM | $1.50 | $1.05 | $0.30 | $0.15 |
| FEED | $0.75 | $0.525 | $0.15 | $0.075 |

### Nest development

| Level | Price | Egg NFT | VHouse Development | Bank |
| ---: | ---: | ---: | ---: | ---: |
| 1 | $0.75 | $0.525 | $0.15 | $0.075 |
| 2 | $1.50 | $1.05 | $0.30 | $0.15 |
| 3 | $3.00 | $2.10 | $0.60 | $0.30 |
| 4 | $6.00 | $4.20 | $1.20 | $0.60 |
| 5 | $12.00 | $8.40 | $2.40 | $1.20 |
| 6 | $24.00 | $16.80 | $4.80 | $2.40 |
| 7 | $48.00 | $33.60 | $9.60 | $4.80 |
| 8 | $96.00 | $67.20 | $19.20 | $9.60 |
| 9 | $192.00 | $134.40 | $38.40 | $19.20 |
| 10 | $384.00 | $268.80 | $76.80 | $38.40 |

All payments are in SOL; USD amounts are approximate. One Phantom transaction transfers the three allocations and identifies the Egg and action. Blockchain verification precedes progression and updates the existing Egg balance and growth chart. Historical transactions retain their original recorded values. Minting remains a separate $0.75 fee plus account rent and network fees.

## Technology

VHouse combines:

- HTML, CSS, and JavaScript.
- GitHub Pages.
- Supabase.
- Solana and Token-2022.
- Phantom Wallet.
- IPFS and Pinata.
- Solana RPC and Solscan.

## Development Milestone — December 2026

VHouse has expanded its integrated NFT development and blockchain services.

Completed development includes:

- Game environments, navigation, startup authentication and wallet integration.
- VCard creation, customization, ownership verification, external NFT loading and Burn & Reclaim.
- Token-2022 NFT minting, IPFS artwork and metadata, and blockchain transaction verification.
- NFT balance history, growth visualization and the VCard Billboard.
- Journey development payments, timed encounters and reward distribution.
- Tower Raid development payments, boss battles and separate gameplay rewards.
- Dragon Egg development through WARM, MAX WARM, FEED and 30 repeatable Nest skill purchases.
- Player Mirror deck storage, active player counter and initial leaderboard interfaces.
- Updated new-player introduction and How 2 NFT development explanations.
- Published privacy policy page.

## Remaining Development

- [ ] Close off Battle Road and Leaderboards with Coming Soon.
- [x] Review how money moves through VHouse.
- [ ] Refine VHouse's purpose and functionality (in progress).
- [ ] Update the preload system and privacy (policy page published; startup and remaining privacy procedures still under review).
- [ ] Add images.
- [ ] Add a brain to the system.

Live Phantom transaction testing, gameplay verification and production security testing remain outstanding. Privacy contact details, retention periods, account deletion procedures and age requirements still require confirmation.

---

**V HOUSE: A Journey of Creation**  
**A Zetsu Reality**  
**From The Zetsumetsu Corporation**

**Artworqq Kevin Suber**  
© 2024–2026 The Zetsumetsu Corporation. All rights reserved.
