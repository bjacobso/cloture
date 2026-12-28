import Std

/- CORE-1: safety of a closed, instantiated expression.
   `step` is one reduction, including evaluation-context steps.
   A specified dynamic error is a terminal outcome, not a stuck term. -/
namespace Forma

inductive Ty where
  | unit | bool | int | string | syntax
  | keyword (name : String)
  | vector (elem : Ty)
  | record (fields : List (String × Ty))
  | arrow (args : List Ty) (rest : Option Ty) (result : Ty)

inductive Fault where
  | bounds | overflow | divisionByZero

structure Machine (Term : Type) where
  closedTyped : Term → Ty → Prop
  value : Term → Prop
  error : Term → Fault → Prop
  step : Term → Term → Prop

variable {Term : Type}

def Progress (m : Machine Term) : Prop :=
  ∀ e t, m.closedTyped e t →
    m.value e ∨ (∃ f, m.error e f) ∨ ∃ e', m.step e e'

def Preservation (m : Machine Term) : Prop :=
  ∀ e e' t, m.closedTyped e t → m.step e e' → m.closedTyped e' t

-- Expressions after resolving variables to lexical addresses, expanding
-- aliases and instantiating type schemes. A group stores recursive bodies.
inductive Core where
  | atom (ty : Ty) (literal : String)
  | var (slot : Nat)
  | fn (arity : Nat) (rest : Bool) (body : Core)
  | app (callee : Core) (args : List Core)
  | bind (rhs body : Core)
  | group (functions : List Core) (body : Core)
  | branch (test yes no : Core)
  | record (fields : List (String × Core))
  | vector (items : List Core)
  | primitive (name : String)
  | annotation (body : Core) (ty : Ty)
  | fault (reason : Fault)

structure State where
  term : Core
  env : List Nat
  heap : Nat → Option (Core × List Nat)

def CoreSafety (semantics : Machine State) : Prop :=
  Progress semantics ∧ Preservation semantics

-- A concrete D2 sublanguage with the vector and index already evaluated.
-- Represent the signed index mathematically; a negative index never wraps.
inductive Expr where
  | num (n : Int)
  | nth (xs : List Int) (i : Int)
  | fault (f : Fault)

def lookup (xs : List Int) (i : Int) : Expr :=
  if i < 0 then .fault .bounds else
  match xs[i.toNat]? with
  | none => .fault .bounds
  | some n => .num n

inductive Step : Expr → Expr → Prop where
  | nth (xs i) : Step (.nth xs i) (lookup xs i)

def d2 : Machine Expr where
  closedTyped e t := match e with
    | .num _ | .nth .. => t = .int
    | .fault _ => True
  value e := ∃ n, e = .num n
  error e f := e = .fault f
  step := Step

theorem progressD2 : Progress d2 := by
  intro e t _
  cases e with
  | num n => exact .inl ⟨n, rfl⟩
  | fault f => exact .inr (.inl ⟨f, rfl⟩)
  | nth xs i => exact .inr (.inr ⟨_, Step.nth xs i⟩)

theorem preservationD2 : Preservation d2 := by
  intro e e' t ht hs
  change Step e e' at hs
  cases hs
  change t = .int at ht
  subst t
  simp only [d2]
  split <;> trivial

-- GROUP ties a closure back to its own environment. Try representing the
-- heap by addresses, with an inductive relation for well-typed closures.
abbrev Addr := Nat
abbrev Heap := Addr → List Addr
inductive CapturesTyped (h : Heap) : Addr → Prop where
  | closure (a : Addr) (children : ∀ b ∈ h a, CapturesTyped h b) : CapturesTyped h a

-- Even a single recursive function creates a self edge. No finite
-- derivation of the naïve closure premise can justify the GROUP rule.
theorem noSelfCapture {h : Heap} {a : Addr} (ok : CapturesTyped h a) :
    a ∉ h a := by
  induction ok with
  | closure a _ ih =>
    intro edge
    exact ih a edge edge

def loopHeap : Heap := fun _ => [0]
theorem groupCounterexample : ¬ CapturesTyped loopHeap 0 :=
  fun ok => noSelfCapture ok (by simp [loopHeap])

-- For each finite observation depth, a self reference can be inspected.
def ReachableAt (h : Heap) (allocated : Addr → Prop) : Nat → Addr → Prop
  | 0, _ => True
  | n+1, a => allocated a ∧ ∀ b ∈ h a, ReachableAt h allocated n b

theorem loopAtEveryDepth (n : Nat) : ReachableAt loopHeap (· = 0) n 0 := by
  induction n with
  | zero => trivial
  | succ n ih => simpa [ReachableAt, loopHeap] using ih

end Forma
