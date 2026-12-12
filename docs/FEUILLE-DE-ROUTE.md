# LOOKIA: feature roadmap

*12 December 2026. Evaluation only: none of these features has been built.*

Scores are a judgement from the code and `docs/REVUE-BOUTIQUE.md`, not market data. Customer demand should be checked with 5 to 10 boutiques.

| Feature | Already there | Value | Demand | Feasible | Effort | Running cost / dependency | Upkeep | Commercial potential | Class |
|---|---|---|---|---|---|---|---|---|---|
| **G. Multi-tenant isolation** | Mostly (see below) | High | Implicit | High | S–M | None | Low | Required to sell | **Essential for launch** |
| **E. AI product content** | Captions, hashtags, offers in the Studio and publishing. Missing: product description and title in the product form | High | High | High | S | Low; AI text key | Low | High | **Launch** (product form button); campaign ideas later |
| **B. Analytics** | Revenue, best sellers, stock value, social likes | High | High | High | M | None | Low | High | Corrections and cash collected: **launch**. Margin, dormant stock, retention: **post-launch** |
| **D. Loyalty and CRM** | Purchase history, balance, credit, WhatsApp link | High | High | Med | M | WhatsApp API bills each marketing message | Med | High | Segments, VIP, reminders: **post-launch**. Automated campaigns: **future** |
| **A. AI business assistant** | Nothing | Med–High | Unproven | Med | M–L | AI cost per question | Med | High as paid option | **Post-launch**, after B |
| **C. Omnichannel** | Publishing to 3 networks; physical shop | Med | Varies | Low–Med | XL | Meta approval; changing APIs | High | Med | **Future**. Automatic two-way sync: **not recommended now** |
| **F. Marketplace** | Opt-in showcase on the homepage | Med | Two-sided, unproven | Med | XL | Hosting, moderation, AI cost | High | High if volume | **Future**. First step: public page per boutique |

**Rules to build in**
- **A:** the server computes every figure; the AI only comments on figures it receives and says "données insuffisantes" otherwise.
- **C:** LOOKIA stays the only source of stock. Start with one-way catalogue export. Product tagging needs an approved Instagram Shop; [Meta's documentation](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/product-tagging) excludes Stories and Creator accounts. Availability for Moroccan shops must be confirmed in Commerce Manager. Channels need stock per size first, and today a sale only changes the product total.
- **D:** Moroccan law 09-08 requires prior, provable consent for direct marketing ([CNDP guide](https://www.cndp.ma/wp-content/uploads/2025/07/fiche_CNDP_Prospection_RT_fr.pdf); it mentions exceptions, so have a lawyer confirm). Needs a consent date, source and opt-out per customer before any campaign. [WhatsApp charges every marketing template delivered](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).

### G. Isolation check (code reading)
**Solid:** every business table except return lines carries the shop id (those are reached through their return); the server filters queries automatically; forms verify that linked products, customers and accounts belong to the shop; personal photos and social tokens are protected.

**To fix before selling (separate approval):**
1. Disabling a shop does not block its employees; they keep their access.
2. Stock managers receive revenue and recent sales from the server.
3. No subscription, plan or billing model exists.
4. Background jobs and scheduled tasks bypass the automatic filter by design; they look correct but have no cross-shop test. Only products and Studio projects have isolation tests; add one per resource.
5. The database does not itself prevent a row from linking to another shop's record; only the application does.
6. `/api/metrics` (platform revenue) is open when no token is set. The nginx setup hides it, the direct `artisan` or tunnel mode may not.
7. Best-seller figures ignore returns and discounts, so they do not match revenue.

### Other launch blockers
- **Try-on licence:** Hugging Face and Replicate models are non-commercial. I found no published terms for your current provider (Wearo), and its code sends a fixed `localhost` origin. Confirm commercial rights in writing or use FASHN.
- Printed receipt and invoice with ICE, sales-assistant role, backups, demo passwords, Meta and TikTok app approval (already in your review document).

**Suggested order after the redesign:** G fixes → receipt and sales-assistant role → B corrections and E button → pilot with a few boutiques → stock per size → D → A → C / F based on feedback.
