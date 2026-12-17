---
layout: post
date: 2026-12-16
title: "Full-vocab OPD for free!"
title_reference:
  title: "Adversarial Training for Free!"
  url: https://arxiv.org/abs/1904.12843
frame_figures: true
citation_key: amos2026full
bibliography: /data/full-vocab-opd.bib
---

{% include bibliography.html %}

It's been over ten years since my [last](https://bamos.github.io/2016/08/09/deep-completion/) blog post,
time for another!

On-policy distillation (OPD)
is a key part of post-training
{% include cite.html keys="agarwal2024on,gu2024minillm,lu2025on,ma2026mopd,kimiteam2026kimi,deepseekai2026deepseekv41,xiaomillmcoreteam2026mimo,nvidia2026nemotron,reflectionteam2026beam" %}.
There is an incorrect belief that full-vocabulary OPD is
*inherently* memory- and compute-intensive.
Here are twenty-two recent papers mentioning this:

<div class="quote-list" role="region" aria-label="Quotations from the literature" tabindex="0" markdown="1">
1. *“Computing the full KL over the vocabulary is expensive.”*{% include cite.html keys="lian2026ui" %}
2. *“Full teacher supervision is costly to compute online”*{% include cite.html keys="zhang2026distillationb" %}
3. *“[full-vocabulary supervision] incurs prohibitive computational cost”*{% include cite.html keys="meng2026unbiased" %}
4. *“Full-vocabulary probability matching creates a memory bottleneck”*{% include cite.html keys="xiong2026ovd" %}
5. *“full-vocabulary KD requires costly output-head backpropagation.”*{% include cite.html keys="zhang2026distillationa" %}
6. *“caching and transferring [full-vocabulary logits] is prohibitively expensive”*{% include cite.html keys="kang2026asyncopd" %}
7. *“both GKD and DistiLLM with full vocabulary incur out-of-memory (OOM) errors”*{% include cite.html keys="ko2026scaling" %}
8. *“Computing the full-vocabulary KL divergence is computationally expensive.”*{% include cite.html keys="bousselham2026vold" %}
9. *“computing the f-divergence at the vocabulary level remains computationally expensive”*{% include cite.html keys="zhang2026justopd" %}
10. *“full-vocabulary distillation which requires shipping the entire vocabulary distribution per token.”*{% include cite.html keys="ma2026mopd" %}
11. *“computing [the forward KL] over the entire vocabulary incurs substantial memory overhead.”*{% include cite.html keys="jin2026entropy" %}
12. *“computing the full teacher distribution over a vocabulary of ∼151K tokens is expensive.”*{% include cite.html keys="liu2026teacher" %}
13. *“These objectives require full-vocabulary probabilities at every position and can be memory-intensive.”*{% include cite.html keys="zhu2026many" %}
14. *“[Full-vocabulary] yields denser gradients compared to sampled-token OPD, at the cost of O(BTM) memory”*{% include cite.html keys="li2026rethinking" %}
15. *“directly backpropagating through the full vocabulary is memory-intensive, especially for long reasoning sequences.”*{% include cite.html keys="miao2026look" %}
16. *“Transferring and storing full-vocabulary teacher distributions incurs substantial communication and memory costs”*{% include cite.html keys="zhao2026dial" %}
17. *“storing teacher logits demands O(BT&#124;V&#124;) memory, which becomes infeasible for long-context training at modern vocabulary sizes.”*{% include cite.html keys="yang2026oprd" %}
18. *“full-vocabulary OPD incurs prohibitive communication and memory footprints during distributed rollout generation, severely hindering scalability.”*{% include cite.html keys="yang2026resopd" %}
19. *“The most widely adopted fix replaces the single-sample estimator with a full-vocabulary token-level KL, incurring significant compute overhead”*{% include cite.html keys="oh2026kl" %}
20. *“Evaluating the full-vocabulary KL requires a vocabulary-wide comparison at every visited prefix, which can be expensive for large vocabularies and long responses.”*{% include cite.html keys="xu2026reward" %}
21. *“computing the reverse KL over the full vocabulary at every token position is computationally expensive, especially for large language models with very large vocabularies.”*{% include cite.html keys="lin2026on" %}
22. *“Evaluating (1) over the full vocabulary requires transporting a vocabulary-sized distribution through the training framework at every position, which is prohibitively expensive”*{% include cite.html keys="li2026data" %}
</div>

Even though a naïve implementation may have these issues, this post quickly covers
how they can be overcome in most cases with the right infrastructure.
We implemented this at scale in Beam's production multi-teacher OPD run
to merge our agentic and alignment experts{% include cite.html keys="reflectionteam2026beam" %}.
The slivers in this diagram show how fast the full-vocabulary portions are
in comparison to the longer-running inference, teacher annotation,
and trainer step times:

{: #fig-opd-timeline .figure-intro }

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/hidden-state-transport-and-kl.png"
   url="/data/2026-12-16-full-vocab-opd/hidden-state-transport-and-kl.png"
   caption="The overhead of full-vocab OPD is negligible."
%}

*Disclaimer.*
By "free," I mean that full-vocab OPD has negligible compute
and memory overhead relative to the naïve implementation.
The gains from full-vocabulary OPD can be marginal
although still non-zero, especially in settings where
the student samples do not give good coverage over the
teacher's distribution.
Storing the teacher's hidden states on disk for reproducability
and replayability can incur significant disk space.
And, these improvements may not be straightforward
to apply when the teacher is not frozen, as in self-distillation
methods like OPSD{% include cite.html keys="zhao2026self" %},
SDFT{% include cite.html keys="shenfeld2026self" %},
and SDPO{% include cite.html keys="hubotter2026reinforcement" %}.
With many teachers, keeping all of the LM heads on the
trainer can become memory intensive, although
{% include citet.html key="deepseekai2026deepseekv4" name="DeepSeek-V4" url="https://arxiv.org/html/2606.19348v1#S5.SS2.SSS2" %}
propose a nice way of getting around this.

Some parts of this blog post come from my
presentation on [post-training Beam](<https://bamos.github.io/presentations/2026.beam.html>){:target="_blank" rel="noopener noreferrer"}.

## Preliminaries and background
{: .section-zero }

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/token-kl.png"
   url="/data/2026-12-16-full-vocab-opd/token-kl.png"
   caption="OPD minimizes the KL between the student's and teacher's distributions."
%}

In on-policy distillation, a student distribution $p_\theta$ is optimized to match
a teacher distribution $p_T$ by generating *on-policy* samples from the student.
We'll focus on OPD for autoregressive Transformer language models over discrete token sequences.
At each prefix, both models predict a categorical distribution over the vocabulary.
Given a prompt $x\sim\mathcal D$, the flow is roughly:

1. sample a rollout from the student, $y=(y_1,\ldots,y_N)\sim p_{\bar\theta}(\cdot\mid x)$
2. compute the teacher's next-token log-probabilities $\log p_T(\cdot\mid c_t)$ on each prefix $c_t=(x,y_{<t})$
3. compute a divergence between $p_\theta(\cdot\mid c_t)$ and $p_T(\cdot\mid c_t)$

From an inference perspective, step 1 is decode-heavy and step 2 is prefill-heavy
since we can process the entire rollout with the teacher in parallel.
That's why teacher annotation is so much faster than student generation
in the example shown in [Figure 1](#fig-opd-timeline).

We'll consider the reverse KL here. Other common choices include the forward KL
and the generalized Jensen–Shannon divergence as done in {% include citet.html keys="agarwal2024on" %}.
Everything in this post applies to those as well.
The token-level reverse-KL OPD objective is given by

$$
\min_\theta\;
\mathop{\mathbb E}\limits_{x\,\sim\,\mathcal D}\,
\mathop{\mathbb E}\limits_{y\,\sim\,p_{\bar\theta}(\cdot\,\mid\,x)}\allowbreak\left[
\sum_{t=1}^N D_{\mathrm{KL}}\!\left(
p_\theta(\cdot\mid c_t)\,\|\,p_T(\cdot\mid c_t)
\right)\right],
$$
{: #eq-opd .equation }

where the KL is defined by

$$
\begin{aligned}
D_{\mathrm{KL}}(p\,\|\,q)
&= \mathop{\mathbb E}\limits_{v\,\sim\,p}\bigl[\log p_v-\log q_v\bigr] \\
&= \sum_{v=1}^V p_v\bigl[\log p_v-\log q_v\bigr]
\end{aligned}
$$
{: #eq-kl .equation }

for a vocabulary size $V$.
Here, $\bar\theta$ denotes the (possibly stale) student parameters used to generate the rollout.
When $\bar\theta=\theta$, [equation](#eq-opd) recovers the expected
sequence-level reverse KL by the chain rule.
We hold the sampled prefixes fixed when taking gradients.
The KL is typically applied only over trainable tokens in a batch.

OPD can share many infrastructural components with a distributed RL system,
including rollout generation, sandboxing, batching, and asynchronous weight
synchronization.
Here's what our (relatively standard) system looks like for Beam:

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/infrastructure.png"
   url="/data/2026-12-16-full-vocab-opd/infrastructure.png"
   caption="OPD implemented within distributed RL infrastructure."
%}

**Full-vocabulary** OPD refers to the fact that [equation](#eq-kl)
uses all $V$ vocabulary entries at each of the $N$ output positions.
Without further modifications, this is undoubtedly memory-expensive for
vocabularies in the 100k+ range!
In this post, we'll consider OPD in Beam (a 501B-A23B MoE)
for estimating some concrete numbers.
Here's how much memory the teacher's next-token predictions take:

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/targets-full.png"
   url="/data/2026-12-16-full-vocab-opd/targets-full.png"
   caption="Instantiating the full-vocabulary next-token predictions is memory-intensive."
%}

### Reverse KL estimators

There are a few ways around the large memory here.
One idea is to do a Monte Carlo estimation of the KL in
[equation](#eq-kl)
with the token the student sampled, since we already have that token
and we're transferring that to the trainer anyway.
When $\bar\theta=\theta$ and we're sampling from the full student distribution,
the rollout $y$ we sample in [equation](#eq-opd)
also gives us a sample $v=y_t$ for the expectation in [equation](#eq-kl)
at each prefix $c_t$.
This approach was popularized by {% include citet.html key="lu2025on" %}
and significantly reduces the memory:

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/targets-sampled.png"
   url="/data/2026-12-16-full-vocab-opd/targets-sampled.png"
   caption="Student-sampled OPD significantly reduces the memory requirements."
%}

However, the downside of the student-sampled KL estimator is **higher variance**,
and in async setups this approach now requires importance weighting
since the sample from the inference server is no longer a sample
from the latest parameters the trainer has.
Importance weighting here is standard and further discussed
in {% include citet.html keys="lu2025on,kang2026asyncopd,minimax2026forge" %}.

Another option is to send the teacher's $k$ most likely tokens at each position,
along with their log-probs{% include cite.html keys="ma2026mopd,rang2026near" %}.
The downside is that truncating the sum introduces **bias**.
Interestingly, {% include citet.html key="meng2026unbiased" %} show that
if we sample from the full student distribution, we can reuse that token
to get an unbiased estimate of the gradient from the remaining $V-k$ tokens.

You can read more about Monte Carlo KL estimators in
{% include citet.html keys="schulman2020approximating,tang2025few,amos2026numerical" %}.

## Hidden-state transport

We'll first address how to get around the significant memory overhead
of instantiating the full-vocabulary next-token log-probs
in [equation](#eq-kl)
using the hidden-state transport approach from
{% include citet.html key="zhang2026kdflow" name="KDFlow" url="https://arxiv.org/abs/2603.01875v1" %},
{% include citet.html key="deepseekai2026deepseekv4" name="DeepSeek-V4" url="https://arxiv.org/html/2606.19348v1#S5.SS2.SSS2" %},
and {% include citet.html key="pai2026nitrobrew" name="Nitrobrew" %}.
{% include citet.html key="mistralai2026mistral" name="Mistral Large 4" %}
also uses this approach.

The problem is that the teacher annotations are often computed
on separate nodes from the trainer and that the results
need to be transported from the teacher nodes to the trainer
nodes so the trainer can compare them to the student's predictions
and compute the divergence.
Even smaller synchronous setups that share the same nodes may still
require communication between the teachers and the trainer if the
models don't fit on the same GPUs.

The key insight is to transport the final hidden state
immediately before the teacher's predictions instead of
the predictions themselves.
The hidden states are fed directly into the teacher's LM
head and are significantly smaller than the
full-vocabulary next-token predictions.
The LM head is often just a final linear layer applied to
the hidden state, possibly with tricks like softcapping.
So, since the teacher is frozen, we can keep a copy of its LM head $W_T$
on the trainer and recover all $V$ logits from the hidden state $h_T$
with $h_T W_T^\top$.
The log-probabilities can be obtained from the logits, but you'll
see in the next section why we stop at the logits for now.

Here's a rough estimate for Beam under idealized generation and
networking conditions:

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/transport.png"
   url="/data/2026-12-16-full-vocab-opd/transport.png"
   caption="Transporting hidden states significantly reduces the communication cost."
%}

## Blockwise KL computation

{% include image.html
   img="/data/2026-12-16-full-vocab-opd/chunks.png"
   url="/data/2026-12-16-full-vocab-opd/chunks.png"
   caption="The blockwise KL computation is memory-efficient and only instantiates small portions at a time."
%}

Next, we turn to using the hidden states to compute the KL.
Naïvely instantiating the full-vocab predictions still has problems
on the trainer. If we apply both LM heads to all $N$ output positions
at once, we now have *two* $N \times V$ matrices of logits in GPU
memory for the student and teacher.
In Beam{% include cite.html keys="reflectionteam2026beam" %}, we propose
to use a fused blockwise kernel to compute the divergence.
We only instantiate the predictions for a small chunk of the rollout at a time,
so even with the full vocabulary, the memory overhead of the logits is
negligible.
{% include citet.html key="pai2026nitrobrew" name="Nitrobrew" url="https://github.com/tilde-research/nitrobrew-release" %}
uses a similar approach, chunking along the vocabulary dimension, and
{% include citet.html key="mistralai2026mistral" name="Mistral Large 4" %}
uses a fused kernel for the backward pass.
Vishal Padia has also reimplemented a version of this kernel
in [this blog post](<https://kyrieblunders.bearblog.dev/glint-mopd/>){:target="_blank" rel="noopener noreferrer"}.

**Summing over the $N$ output positions** in [equation](#eq-opd).
To predict the last token in the rollout, both models have to see all
of the previous tokens. But we don't need any of the previous *logits*
to compute the KL there. Once we have the hidden states, we could
apply the two LM heads one position at a time and free the logits
as soon as we've computed the KL. In practice, we'd like to do
matrix-matrix multiplications, so we do this for $C$ positions at a
time. This reduces the memory for the logits from $O(NV)$ to $O(CV)$.

**Summing over the $V$ vocabulary entries** in [equation](#eq-kl).
If we called `log_softmax` on the student's and teacher's logits,
we'd instantiate two more $C \times V$ matrices. This is why we
stopped at the logits in the previous section. We only need each
pair of log-probs for a single term in the sum, so we can fuse
the computation of the log-probs with the sum itself.

The slightly tricky part is that we need all $V$ logits in a row to
compute even one log-prob. So, after applying each model's logit
softcap, we make two passes over the vocabulary in tiles of $B$ entries
with a single Triton kernel. On the first pass, we compute the softmax
normalizer for each model using the online algorithm from
{% include citet.html key="milakov2018online" %}. On the second, we
compute the log-probs for each tile and immediately add its contribution
to the KL.

**What about the backward pass?** We need the logits again to compute
the student's gradients. As in FlashAttention{% include cite.html keys="dao2022flashattention" %},
we save the softmax statistics from the forward pass and recompute
the logits a chunk at a time. Here, we just reapply both LM heads to
the hidden states we still have on the trainer. We also reuse the
per-token KL from the forward pass.

### The forward pass

Here's pseudocode from [Algorithm 1 of Beam's technical report](<https://arxiv.org/pdf/2611.26358v1#page=63>){:target="_blank" rel="noopener noreferrer"}.
For simplicity it omits details like logit softcapping.
And be sure to implement this in a numerically stable way!
See {% include citet.html key="amos2026numerical" %} 😉


<div class="kl-algorithm" markdown="0">
  <p><b>Algorithm 1</b> Blockwise reverse KL: forward computation</p>
  <div><b>Inputs:</b> student hidden states $H_S$ and head $W_S$; frozen teacher hidden states $H_T$ and head $W_T$.</div>
  <div><b>Parameters:</b> token chunk size $C$ and vocabulary tile size $B$.</div>
  <ol>
    <li>partition rows into $J=\lceil N/C\rceil$ blocks $\mathcal{I}_j$ and vocabulary into $L=\lceil V/B\rceil$ blocks $\mathcal{V}_b$</li>
    <li><b>for</b> row block $j=1,\ldots,J$ <b>do</b></li>
    <li class="indent-1">project logits $Z_{S,\mathcal{I}_j}\gets H_{S,\mathcal{I}_j}W_S^{\mathsf{T}},$&emsp;$Z_{T,\mathcal{I}_j}\gets H_{T,\mathcal{I}_j}W_T^{\mathsf{T}}$</li>
    <li class="indent-1"><b>for</b> row $i\in\mathcal{I}_j$ <b>in parallel do</b></li>
    <li class="indent-2">$(m_S,\lambda_S)\gets\operatorname{SoftmaxStats}(Z_{S,i,:}),$&emsp;$(m_T,\lambda_T)\gets\operatorname{SoftmaxStats}(Z_{T,i,:})$</li>
    <li class="indent-2">$K_i\gets0$</li>
    <li class="indent-2"><b>for</b> column block $b=1,\ldots,L$ <b>do</b></li>
    <li class="indent-3">slice student and teacher logits $u_S\gets Z_{S,i,\mathcal{V}_b},$&emsp;$u_T\gets Z_{T,i,\mathcal{V}_b}$</li>
    <li class="indent-3">$\log p\gets u_S-m_S-\lambda_S,$&emsp;$\log q\gets u_T-m_T-\lambda_T$</li>
    <li class="indent-3">accumulate $K_i\gets K_i+{}$<wbr>$\sum_{v\in\mathcal{V}_b}e^{\log p_v}(\log p_v-\log q_v)$</li>
    <li class="indent-2"><b>end for</b></li>
    <li class="indent-1"><b>end for</b></li>
    <li class="indent-1"><b>release</b> the logit buffers $Z_{S,\mathcal{I}_j}$ and $Z_{T,\mathcal{I}_j}$</li>
    <li><b>end for</b></li>
    <li><b>return</b> $K=(K_1,\ldots,K_N)\in\mathbb{R}^{N}$, the per-token reverse KL losses</li>
    <li class="helper"><b>function</b> $\operatorname{SoftmaxStats}(z)$</li>
    <li class="indent-1">$m\gets-\infty,$&emsp;$s\gets0$</li>
    <li class="indent-1"><b>for</b> column block $b=1,\ldots,L$ <b>do</b></li>
    <li class="indent-2">$u\gets z_{\mathcal{V}_b},$&emsp;$m'\gets\max(m,\max_v u_v)$</li>
    <li class="indent-2">rescale $s\gets e^{m-m'}s+\sum_v e^{u_v-m'}$; $m\gets m'$</li>
    <li class="indent-1"><b>end for</b></li>
    <li class="indent-1"><b>return</b> $(m,\log s)$, the row maximum and shifted log normalizer</li>
    <li><b>end function</b></li>
  </ol>
</div>

## Bonus: easier async OPD

One last note: full-vocab OPD makes async setups easier.
In these setups, staleness from the inference server causes policy drift
and biases the [student-sampled](#reverse-kl-estimators) KL computation
in [equation](#eq-kl), in addition to changing the distribution of prefixes in
[equation](#eq-opd){% include cite.html keys="rang2026near,chen2026fopd,wu2026asynchronous" %}.
At a fixed prefix $c_t$, we can correct the bias in the sampled KL
with importance sampling, assuming the inference distribution covers the
support of the current student. For examples, see
{% include citet.html keys="lu2025on,minimax2026forge,kang2026asyncopd" %}.
We multiply the sampled log-prob difference by
${p_\theta(y_t\mid c_t)/p_{\bar\theta}(y_t\mid c_t)}$.
Clipping this weight can reduce variance, but it also introduces bias.

Full-vocabulary setups no longer need importance weighting at the
divergence level. We simply recompute the student's log-probs on the
trainer with the latest weights and sum over all $V$ vocabulary entries
in [equation](#eq-kl). This includes tokens excluded by top-$p$ sampling,
which we used in Beam{% include cite.html keys="reflectionteam2026beam" %}.
The distribution of prefixes in [equation](#eq-opd)
can still be stale. {% include citet.html key="yu2026how" %} further
measure the impact of this staleness on training quality.

We could additionally downweight trajectories that the latest student
is much less likely to generate. But from an imitation learning
perspective, there's nothing wrong with supervising the student on
slightly off-policy samples. In fact, DAgger{% include cite.html keys="ross2011reduction" %}
explicitly aggregates supervision from trajectories sampled by earlier
policies! In theory, we could even sample completely random trajectories
and train the student to match the teacher at each prefix, although
this wouldn't be very sample-efficient. And at convergence, assuming
the only difference is weight staleness, the inference policy will be
the trainer policy.

Thanks for reading! 👋

<div class="post-citation" markdown="1">
{% include cite-post.html heading="Citations" intro="If you found this useful, please consider citing this post as:" %}
</div>
