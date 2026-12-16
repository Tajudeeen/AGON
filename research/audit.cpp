#include <bits/stdc++.h>
using namespace std;
using P=array<double,5>;
using W=array<double,6>;
using Table=array<int,32>;
double dataP[6][5760][5][2];
struct Step {P fill;int flags=0;W target[4]{};};
int main(){
 ifstream in("raw.bin",ios::binary);if(!in.read((char*)dataP,sizeof dataP))return 1;
 map<Table,array<int,3>> uniq;
 for(int i=0;i<15625;i++){
  array<int,3> code={i/625,i/25%25,i%25}; Table t;t.fill(4);
  for(int m=0;m<32;m++)for(int k:code)if(m&(1<<(k/5))){t[m]=k%5;break;}
  uniq.emplace(t,code);
 }
 vector<Table> rules;ofstream names("rules.txt");
 for(auto &[t,c]:uniq){rules.push_back(t);for(int k:c)names<<k<<" ";names<<"\n";}
 int N=rules.size();cerr<<N<<" distinct tables\n";
 for(int delay:{0,1})for(int fee:{0,1}){
 vector<double> scores(5754*N);
 #pragma omp parallel for schedule(static)
 for(int n=0;n<5754;n++){
  auto &day=dataP[n/959];int start=n%959*6;
  Step s[6]{};P prev{};
  for(int i=0;i<6;i++){
   auto &a=s[i];P q;int j=start+i;
   for(int k=0;k<5;k++){
    q[k]=day[j+1][k][0]/day[j][k][0]-1;
    a.fill[k]=day[j+1][k][i==5?0:delay]/day[j][k][i==0?0:delay];
   }
   int h=max_element(q.begin(),q.end())-q.begin(),l=min_element(q.begin(),q.end())-q.begin(),old=max_element(prev.begin(),prev.end())-prev.begin();
   if(i&&q[h]>0&&q[h]>prev[h])a.flags|=1;
   if(i&&prev[old]>0&&q[old]<0)a.flags|=2;
   if(accumulate(q.begin(),q.end(),0.)<0)a.flags|=4;
   if(q[h]-q[l]>.0005)a.flags|=8;
   for(auto &t:a.target)fill(t.begin(),t.begin()+5,.2);
   if(h!=l){a.target[0][h]=a.target[1][l]=.30;a.target[0][l]=a.target[1][h]=.10;}
   fill_n(a.target[2].begin(),5,.18);a.target[2][5]=.1;prev=q;
  }
  for(int b=0;b<N;b++){
   W w={.2,.2,.2,.2,.2,0};double v=1,peak=1;
   for(int i=0;i<6;i++){
    auto &a=s[i];double sum=w[5];for(int k=0;k<5;k++){w[k]*=a.fill[k];sum+=w[k];}
    v*=sum;peak=max(peak,v);if(i==5)break;
    for(auto &e:w)e/=sum;
    int action=rules[b][a.flags|(v<peak*.9997?16:0)];
    if(action==4)continue;
    auto &t=a.target[action];double d=0;for(int k=0;k<6;k++)d+=abs(t[k]-w[k]);
    v*=1-fee*.00005*d;w=t;
   }
   scores[n*N+b]=round((v-1)*1e10);
  }
 }
 ofstream f("score"+to_string(delay)+to_string(fee),ios::binary);f.write((char*)scores.data(),scores.size()*8);
 }
}
