// Solana aligned loader ABI. CPI support is isolated to experimental builds.
typedef unsigned char u8;
typedef unsigned long long u64;
typedef long long i64;
#include "keys.h"
#define FN static inline __attribute__((always_inline))
#define CHECK(expr,err) do{if(!(expr))return err;}while(0)
typedef struct {
    u8 unique, signer, writable, executable;
    unsigned original_size;
    u64 key[4],owner[4],lamports,len;
    u8 data[];
} Account;
_Static_assert(sizeof(Account)==88,"account header");
typedef struct {u64 value,peak,position[6];u8 rules[3],log[5];} Side;
typedef struct {
    u8 state,next,winner,padding[5];
    u64 strategy[4],challenger[4],start;
    Side side[2];
    u64 prices[7][5],last_ts[5];
    i64 previous[5];
#ifdef AGON_HYDRA
    u64 crank[4];
#ifdef AGON_DRAW
    u8 entropy[32],basket[8];
#endif
#endif
#ifdef AGON_SLOT_LOCK
    u64 start_slot;
#endif
} Match;
#ifdef AGON_DRAW
_Static_assert(sizeof(Match)==656,"draw match layout");
#elif defined(AGON_HYDRA)
_Static_assert(sizeof(Match)==616,"scheduled title match layout");
#elif defined(AGON_SLOT_LOCK)
_Static_assert(sizeof(Match)==592,"slot experiment layout");
#else
_Static_assert(sizeof(Match)==584,"match layout");
#endif
FN int equal(const u64 *a,const u64 *b){
    return a[0]==b[0]&&a[1]==b[1]&&a[2]==b[2]&&a[3]==b[3];
}
FN void copy(u64 *a,const u64 *b){for(int i=0;i<4;i++)a[i]=b[i];}
FN u64 word(u8 *p){
    u64 x=0;
    for(int i=0;i<8;i++)x|=(u64)p[i]<<(8*i);
    return x;
}
FN int valid(u8 *r){
    return r[0]<25&&r[1]<25&&r[2]<25&&r[0]/5!=r[1]/5&&r[1]/5!=r[2]/5&&r[0]/5!=r[2]/5;
}
// floor(a*b/d) via binary long multiplication. a <= 2^44-1, b <= 1e16,
// b/d <= 2, remainder < d. No compiler helper calls or 128-bit intermediates.
FN u64 scale(u64 a,u64 b,u64 d){
    u64 q=0,r=0;
    for(int j=43;j>=0;j--){
        r=2*r+((a>>j)&1)*b;
        q=q*2+r/d;
        r%=d;
    }
    return q;
}
FN void init(Side *s,u8 *rules){
    for(int j=0;j<3;j++)s->rules[j]=rules[j];
    s->value=s->peak=1000000000000ULL;
    for(int j=0;j<5;j++)s->position[j]=200000000000ULL;
}
#ifdef AGON_TITLES
#include "titles.h"
#endif
#ifdef AGON_HYDRA
#include "trigger.h"
#endif
#ifdef AGON_DRAW
#include "draw.h"
#endif
#ifdef AGON_PDA
#include "pda.h"
#include "handoff.h"
#endif
u64 entrypoint(u8 *input){
    u64 n=*(u64*)input;
#ifdef AGON_DRAW
    CHECK(n==2||n==3||n==4||n==10||n==8,1);
#elif defined(AGON_HYDRA)
    CHECK(n==3||n==4||n==5||n==8,1);
#elif defined(AGON_TITLES)
    CHECK(n==3||n==4||n==5||n==7,1);
#elif defined(AGON_PDA)
    CHECK(n==2||n==4||n==5||n==7||n==8,1);
#else
    CHECK(n==2||n==4||n==7,1);
#endif
#ifdef AGON_DRAW
    Account *a[10]={0};
#elif defined(AGON_HYDRA) || defined(AGON_PDA)
    Account *a[8]={0};
#else
    Account *a[7]={0};
#endif
    u8 *ptr=input+8;
    for(int j=0;j<n;j++){
        Account *acc=(Account*)ptr;
        CHECK(acc->unique==255 && acc->len<=10485760,2);
        a[j]=acc;
        ptr+=88+((acc->len+7)&~7ULL)+10240+8;
    }
    u64 len=*(u64*)ptr;
    u8 *ix=ptr+8;
#ifdef AGON_DRAW
#ifdef AGON_V9
    CHECK((n==2&&len==2)||(n==3&&(len==4||len==10||len==72))||(n==4&&(len==10||len==93))||
          (n==10&&len==77)||(n==8&&(len==2||len==131)),3);
#else
    CHECK((n==2&&len==2)||(n==3&&(len==4||len==10||len==72))||(n==4&&len==10)||
          (n==10&&len==36)||(n==8&&len==2),3);
#endif
#elif defined(AGON_HYDRA)
    CHECK((n==3&&(len==4||len==10))||(n==4&&len==10)||
          (n==5&&len==36)||(n==8&&len==2),3);
#elif defined(AGON_TITLES)
    CHECK((n==3&&(len==4||len==10))||(n==4&&len==10)||
          (n==5&&len==4)||(n==7&&len==2),3);
#else
#ifdef AGON_PDA
    CHECK(n==8?len==131:n==5?len==45:(len==2||len==4||(n==4&&len==93)),3);
#else
    CHECK(len==2||len==4,3);
#endif
#endif
    u8 *program=ix+len;
    // The program id follows the instruction without alignment padding.
    u64 program_id[4];
    for(int i=0;i<4;i++)program_id[i]=word(program+8*i);
#ifdef AGON_DRAW
    if(len==72)return consume_draw(a,ix,program_id);
#endif
#ifdef AGON_PDA
    if(n==8&&len==131)return delegate_match(a,ix,program_id);
    if(len==93)return restore_match(a,ix,program_id);
#ifdef AGON_V9
    if(n==10){
        CHECK(ix[0]==7&&valid(ix+1)&&a[2]->signer&&a[2]->writable,80);
        CHECK(!fund_match(a,ix,program_id),81);
    }
#else
    int derived=n==5;
    if(derived){
        CHECK(ix[0]==7&&valid(ix+1)&&a[2]->signer&&a[2]->writable,80);
        CHECK(fund_match(a,ix,program_id)==0,81);
        n=4;
    }
#endif
#endif
    Account *out=a[0];
    CHECK(out->writable&&equal(out->owner,program_id)&&!out->executable,4);
#ifdef AGON_TITLES
#ifdef AGON_DRAW
    if(n==2){
        CHECK(out->len==sizeof(Match)&&ix[0]==6&&!ix[1],69);
        CHECK(clock_key(a[1]->key)&&clock_owner(a[1]->owner)&&a[1]->len==40,8);
        Match *waiting=(Match*)out->data;
        CHECK(waiting->state==4&&word(a[1]->data+32)>=waiting->start+120,69);
        waiting->state=3;
        return 0;
    }
#endif
    if(n<5)return title_instruction(a,n,ix,len,program_id);
#else
    if(n==2){ // publish [strategy, creator]
        CHECK(len==4&&ix[0]==0&&out->len==64&&a[1]->signer&&out->signer,5);
        CHECK(!out->data[0]&&valid(ix+1),6);
        out->data[0]=1;
        for(int i=1;i<=3;i++)out->data[i]=ix[i];
        copy((u64*)(out->data+8),a[1]->key);
        return 0;
    }
#endif
    CHECK(out->len==sizeof(Match),7);
    Match *m=(Match*)out->data;
#ifdef AGON_DRAW
    int opening=n==10;
#elif defined(AGON_TITLES)
    int opening=n==5;
#else
    int opening=n==4;
#endif
    Account *clock=opening?a[3]:a[1];
    CHECK(clock_key(clock->key)&&clock_owner(clock->owner)&&clock->len==40,8);
    u64 now=word(clock->data+32);
    CHECK(now>0&&now<0x8000000000000000ULL,9);
    if(opening){ // open [match, strategy, challenger, clock]
        Account *s=a[1];
#ifdef AGON_HYDRA
#ifdef AGON_V9
        CHECK(!m->state,10);
#else
        CHECK(ix[0]==1&&valid(ix+1)&&out->signer&&a[2]->signer&&!m->state,10);
#endif
        for(int i=0;i<4;i++)m->crank[i]=word(ix+4+8*i);
        CHECK(m->crank[0]|m->crank[1]|m->crank[2]|m->crank[3],30);
#else
#ifdef AGON_PDA
        if(derived){CHECK(!m->state,82);}else
#endif
        CHECK(len==4&&ix[0]==1&&valid(ix+1)&&out->signer&&a[2]->signer&&!m->state,10);
#endif
#ifdef AGON_TITLES
        CHECK(paired(s,a[4],program_id),11);
        CHECK(!equal((u64*)(a[4]->data+40),a[2]->key),28);
#else
        CHECK(equal(s->owner,program_id)&&s->len==64&&s->data[0]==1,11);
#endif
        CHECK(!equal((u64*)(s->data+8),a[2]->key),12);
        copy(m->strategy,s->key);copy(m->challenger,a[2]->key);
        m->state=1;m->start=now;
#ifdef AGON_SLOT_LOCK
        m->start_slot=word(clock->data);
        CHECK(m->start_slot<=~0ULL-9000,23);
#endif
        init(&m->side[0],s->data+1);init(&m->side[1],ix+1);
#ifdef AGON_DRAW
        m->state=4;
        return request_draw(a,program_id);
#endif
        return 0;
    }
    // Tick [match, clock, BTC, ETH, SOL, XRP, DOGE, optional instructions sysvar].
#ifdef AGON_HYDRA
    CHECK(triggered(a,m->crank,program_id),31);
#endif
#ifdef AGON_PULSE
    // Local recurring instruction. Never accept the indexed v1 path in this build.
    CHECK(len==2&&ix[0]==3&&ix[1]==1,13);
    if(m->state==2||m->state==3)return 0;
    CHECK(m->state==1&&m->next<=6,13);
#else
    CHECK(len==2&&ix[0]==2&&m->state==1&&ix[1]==m->next&&m->next<=6,13);
#endif
    int t=m->next;
    u64 due=m->start+t*15;
#ifdef AGON_SLOT_LOCK
    // Experimental 100 slots/s. The caller cannot supply or shift the grid.
    u64 slot=word(clock->data),target=m->start_slot+1500ULL*t;
    if(slot>target || now>due+5){m->state=3;return 0;}
    if(slot<target)return 0;
#endif
#ifdef AGON_PULSE
    if(now<due)return 0;
#else
    CHECK(now>=due,14);
#endif
    if(now>due+5){m->state=3;return 0;}
#ifdef AGON_DRAW
    for(int k=0;k<5;k++)CHECK(chosen(m->basket[k],a[2+k]->key),15);
#else
    CHECK(feed0(a[2]->key)&&feed1(a[3]->key)&&feed2(a[4]->key)&&feed3(a[5]->key)&&feed4(a[6]->key),15);
#endif
    i64 q[5],sum=0;int hi=0,lo=0,old=0;
    for(int j=0;j<5;j++){
        Account *f=a[j+2];
#ifdef AGON_V10
        // Both observed Lazer layouts share the same price, scale and timestamp fields.
        CHECK(oracle(f->owner)&&!f->executable&&(f->len==134||f->len==144)&&f->data[40]==1,16);
        CHECK(word(f->data)==0xe80fefac240ea1eaULL&&(unsigned int)word(f->data+89)==8,16);
#else
        CHECK(oracle(f->owner)&&!f->executable&&f->len==134&&f->data[40]==1,16);
#endif
        for(int k=0;k<4;k++)CHECK(word(f->data+41+8*k)==f->key[k],17);
        u64 p=word(f->data+73),ts=word(f->data+93);
        CHECK(p&&p<=10000000000000000ULL&&word(f->data+81)<=p/100,18);
        CHECK(ts<=now&&now-ts<=5&&ts>m->last_ts[j],19);
#ifdef AGON_PULSE
        // Grace allows delivery delay, never a quote from a different second.
        // An error rolls back all earlier feed writes in this transaction.
        CHECK(ts==due,22);
#endif
        m->prices[t][j]=p;m->last_ts[j]=ts;
        if(!t)continue;
        u64 before=m->prices[t-1][j];
        CHECK(p<=2*before&&before<=2*p,20);
        q[j]=p>=before?(i64)scale(1000000000,p-before,before):-(i64)scale(1000000000,before-p,before);
        sum+=q[j];
        if(q[j]>q[hi])hi=j;
        if(q[j]<q[lo])lo=j;
        if(m->previous[j]>m->previous[old])old=j;
    }
    m->next++;
    if(!t)return 0;
    for(int z=0;z<2;z++){
        Side *s=m->side+z;
        u64 v=s->position[5];
        for(int j=0;j<5;j++){
            s->position[j]=scale(s->position[j],m->prices[t][j],m->prices[t-1][j]);
            v+=s->position[j];
        }
        CHECK(v>0&&v<(1ULL<<44),21);
        s->value=v;if(v>s->peak)s->peak=v;
        if(t==6)continue;
        unsigned flags=(t>1&&q[hi]>0&&q[hi]>m->previous[hi]) |
          ((t>1&&m->previous[old]>0&&q[old]<0)<<1) |
          ((sum<0)<<2) | ((q[hi]-q[lo]>500000)<<3) | ((v*10000<s->peak*9997)<<4);
        int r=255;
        for(int k=0;k<3;k++)if(flags&(1<<(s->rules[k]/5))){r=s->rules[k];break;}
        s->log[t-1]=r;
        int action=r==255?4:r%5;
        if(action==4)continue;
        s->position[5]=v;
        for(int j=0;j<5;j++){
            u64 w=action==2?18:20;
            if(action<2&&hi!=lo){
                if(j==hi)w=action?10:30;
                if(j==lo)w=action?30:10;
            }
            s->position[j]=v*w/100;
            s->position[5]-=s->position[j];
        }
    }
    for(int j=0;j<5;j++)m->previous[j]=q[j];
    if(t==6){
        u64 x=m->side[0].value,y=m->side[1].value;
        m->winner=x==y?0:x>y?1:2;m->state=2;
    }
    return 0;
}
